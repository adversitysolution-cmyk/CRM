import { createHmac, timingSafeEqual } from "node:crypto"
import { fromWaId } from "@/lib/whatsapp/phone"

/**
 * Meta sends template ids as plain numbers bigger than JavaScript can hold exactly (they come out one digit off). Quoting them
 * before the body is read keeps every digit, so the template can be found again.
 */
export function parseWebhookBody(raw: string): unknown {
  return JSON.parse(raw.replace(/("message_template_id"\s*:\s*)(\d{12,})/g, '$1"$2"'))
}

/** Meta signs every webhook body with the app secret. A request without a valid signature is never trusted. */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null, appSecret: string): boolean {
  if (!appSecret || !signatureHeader || !signatureHeader.startsWith("sha256=")) return false
  const expected = Buffer.from(`sha256=${createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`)
  const actual = Buffer.from(signatureHeader)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Meta's one-time handshake when the webhook is saved: echo the challenge only if our verify token comes back. */
export function checkVerifyHandshake(params: URLSearchParams, expectedToken: string): { ok: true; challenge: string } | { ok: false } {
  const token = params.get("hub.verify_token") ?? ""
  const challenge = params.get("hub.challenge")
  if (params.get("hub.mode") !== "subscribe" || !expectedToken || !challenge) return { ok: false }
  const expected = Buffer.from(expectedToken)
  const actual = Buffer.from(token)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return { ok: false }
  return { ok: true, challenge }
}

export type InboundKind = "TEXT" | "IMAGE" | "DOCUMENT" | "AUDIO" | "VIDEO" | "STICKER" | "LOCATION" | "CONTACTS" | "INTERACTIVE" | "BUTTON" | "REACTION" | "UNSUPPORTED"

export type InboundMessage = {
  phoneNumberId: string
  /** E.164 with a plus. */
  from: string
  profileName: string | null
  waMessageId: string
  at: Date
  kind: InboundKind
  body: string | null
  mediaId: string | null
  mediaMime: string | null
}

export type StatusUpdate = {
  phoneNumberId: string
  waMessageId: string
  status: "sent" | "delivered" | "read" | "failed"
  at: Date
  recipient: string
  pricingCategory: string | null
  billable: boolean | null
  error: { code: number | null; title: string | null; message: string | null } | null
}

export type OtherChange = { field: string; phoneNumberId: string | null; wabaId: string | null; value: Record<string, unknown> }

export type ParsedWebhook = { messages: InboundMessage[]; statuses: StatusUpdate[]; others: OtherChange[] }

const obj = (value: unknown): Record<string, unknown> | null => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null)
const str = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null)
const when = (value: unknown): Date => {
  const seconds = typeof value === "string" || typeof value === "number" ? Number(value) : NaN
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : new Date()
}

function readMessage(message: Record<string, unknown>): { kind: InboundKind; body: string | null; mediaId: string | null; mediaMime: string | null } {
  const type = str(message.type) ?? "unsupported"
  const media = (key: string) => {
    const part = obj(message[key])
    return { mediaId: str(part?.id), mediaMime: str(part?.mime_type), caption: str(part?.caption) }
  }
  switch (type) {
    case "text":
      return { kind: "TEXT", body: str(obj(message.text)?.body), mediaId: null, mediaMime: null }
    case "image": { const m = media("image"); return { kind: "IMAGE", body: m.caption, mediaId: m.mediaId, mediaMime: m.mediaMime } }
    case "video": { const m = media("video"); return { kind: "VIDEO", body: m.caption, mediaId: m.mediaId, mediaMime: m.mediaMime } }
    case "document": { const m = media("document"); return { kind: "DOCUMENT", body: m.caption ?? str(obj(message.document)?.filename), mediaId: m.mediaId, mediaMime: m.mediaMime } }
    case "audio": { const m = media("audio"); return { kind: "AUDIO", body: null, mediaId: m.mediaId, mediaMime: m.mediaMime } }
    case "sticker": { const m = media("sticker"); return { kind: "STICKER", body: null, mediaId: m.mediaId, mediaMime: m.mediaMime } }
    case "button":
      return { kind: "BUTTON", body: str(obj(message.button)?.text), mediaId: null, mediaMime: null }
    case "interactive": {
      const interactive = obj(message.interactive)
      const reply = obj(interactive?.button_reply) ?? obj(interactive?.list_reply)
      return { kind: "INTERACTIVE", body: str(reply?.title), mediaId: null, mediaMime: null }
    }
    case "reaction":
      return { kind: "REACTION", body: str(obj(message.reaction)?.emoji), mediaId: null, mediaMime: null }
    case "location": {
      const location = obj(message.location)
      return { kind: "LOCATION", body: [str(location?.name), str(location?.address)].filter(Boolean).join(", ") || null, mediaId: null, mediaMime: null }
    }
    case "contacts":
      return { kind: "CONTACTS", body: null, mediaId: null, mediaMime: null }
    default:
      return { kind: "UNSUPPORTED", body: null, mediaId: null, mediaMime: null }
  }
}

/** Turns Meta's nested payload into flat lists of messages, delivery updates and everything else. Never throws on odd input. */
export function parseWebhook(body: unknown): ParsedWebhook {
  const out: ParsedWebhook = { messages: [], statuses: [], others: [] }
  const root = obj(body)
  if (!root || root.object !== "whatsapp_business_account" || !Array.isArray(root.entry)) return out
  for (const rawEntry of root.entry) {
    const entry = obj(rawEntry)
    if (!entry || !Array.isArray(entry.changes)) continue
    const wabaId = str(entry.id)
    for (const rawChange of entry.changes) {
      const change = obj(rawChange)
      const value = obj(change?.value)
      const field = str(change?.field)
      if (!change || !value || !field) continue
      const phoneNumberId = str(obj(value.metadata)?.phone_number_id)
      if (field !== "messages") {
        out.others.push({ field, phoneNumberId, wabaId, value })
        continue
      }
      if (!phoneNumberId) continue
      const names = new Map<string, string>()
      for (const rawContact of Array.isArray(value.contacts) ? value.contacts : []) {
        const contact = obj(rawContact)
        const waId = str(contact?.wa_id)
        const name = str(obj(contact?.profile)?.name)
        if (waId && name) names.set(waId, name)
      }
      for (const rawMessage of Array.isArray(value.messages) ? value.messages : []) {
        const message = obj(rawMessage)
        const id = str(message?.id)
        const from = str(message?.from)
        if (!message || !id || !from) continue
        out.messages.push({ phoneNumberId, from: fromWaId(from), profileName: names.get(from) ?? null, waMessageId: id, at: when(message.timestamp), ...readMessage(message) })
      }
      for (const rawStatus of Array.isArray(value.statuses) ? value.statuses : []) {
        const status = obj(rawStatus)
        const id = str(status?.id)
        const state = str(status?.status)
        const recipient = str(status?.recipient_id)
        if (!status || !id || !recipient || (state !== "sent" && state !== "delivered" && state !== "read" && state !== "failed")) continue
        const pricing = obj(status.pricing)
        const firstError = obj(Array.isArray(status.errors) ? status.errors[0] : null)
        out.statuses.push({
          phoneNumberId,
          waMessageId: id,
          status: state,
          at: when(status.timestamp),
          recipient: fromWaId(recipient),
          pricingCategory: str(pricing?.category),
          billable: typeof pricing?.billable === "boolean" ? pricing.billable : null,
          error: firstError ? { code: typeof firstError.code === "number" ? firstError.code : null, title: str(firstError.title), message: str(obj(firstError.error_data)?.details) ?? str(firstError.message) } : null,
        })
      }
    }
  }
  return out
}

const RANK = { QUEUED: 0, SENT: 1, DELIVERED: 2, READ: 3, FAILED: 4, RECEIVED: 0 } as const

/**
 * Statuses can arrive out of order (read before delivered). A message only ever moves forward, and a failure always wins,
 * so a late "sent" can never undo a "read".
 */
export function nextMessageStatus(current: keyof typeof RANK, incoming: "sent" | "delivered" | "read" | "failed"): keyof typeof RANK {
  const next = incoming.toUpperCase() as keyof typeof RANK
  if (next === "FAILED") return current === "READ" ? current : "FAILED"
  return RANK[next] > RANK[current] ? next : current
}
