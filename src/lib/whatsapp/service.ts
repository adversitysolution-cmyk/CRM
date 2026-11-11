import "server-only"
import type { WhatsAppAccount, WhatsAppContact, WhatsAppMessage } from "@prisma/client"
import { prisma } from "@/lib/db"
import { sendMedia, sendTemplate, sendText, uploadMedia } from "@/lib/whatsapp/client"
import { tokenFor } from "@/lib/whatsapp/account"
import { isE164, toWaId } from "@/lib/whatsapp/phone"
import { windowOpen } from "@/lib/whatsapp/window"
import { flagNotOnWhatsApp } from "@/lib/whatsapp/contact-flags"
import { describeWhatsAppError } from "@/lib/whatsapp/errors"
import { numberFor } from "@/lib/whatsapp/routing-service"

export type SendFailure = "NO_ACCOUNT" | "INVALID_NUMBER" | "NOT_ON_WHATSAPP" | "WINDOW_CLOSED" | "NO_TOKEN" | "PAUSED" | "FAILED"
export type SendResult = { ok: true; message: WhatsAppMessage } | { ok: false; code: SendFailure; message: string; saved?: WhatsAppMessage }

type Target = { organizationId: string; to: string; leadId?: string | null; sentById?: string | null; accountId?: string | null }

type Prepared = { ok: true; account: WhatsAppAccount; token: string; contact: WhatsAppContact } | { ok: false; result: SendResult }

async function prepare(target: Target): Promise<Prepared> {
  if (!isE164(target.to)) return { ok: false, result: { ok: false, code: "INVALID_NUMBER", message: "Enter the number with its country code, like +919876543210." } }
  // Without a named number, the support number is used (a reply goes from the number the customer last wrote to). When none can send, the oldest one explains why.
  const account = target.accountId
    ? await prisma.whatsAppAccount.findFirst({ where: { organizationId: target.organizationId, id: target.accountId } })
    : ((await numberFor(target.organizationId, "SUPPORT", { phone: target.to })) ?? (await prisma.whatsAppAccount.findFirst({ where: { organizationId: target.organizationId }, orderBy: { connectedAt: "asc" } })))
  if (!account) return { ok: false, result: { ok: false, code: "NO_ACCOUNT", message: "No WhatsApp number is connected for this company." } }
  if (account.status === "PAUSED") return { ok: false, result: { ok: false, code: "PAUSED", message: "WhatsApp is paused for this company." } }
  const token = tokenFor(account)
  if (!token) return { ok: false, result: { ok: false, code: "NO_TOKEN", message: "This WhatsApp number has no valid connection. Reconnect it." } }
  const contact = await prisma.whatsAppContact.upsert({
    where: { organizationId_phone: { organizationId: target.organizationId, phone: target.to } },
    create: { organizationId: target.organizationId, phone: target.to },
    update: {},
  })
  return { ok: true, account, token, contact }
}

async function record(target: Target, account: { id: string }, input: { kind: "TEXT" | "TEMPLATE" | "DOCUMENT" | "IMAGE"; body: string | null; templateName?: string; templateLanguage?: string; mediaMime?: string }, send: () => ReturnType<typeof sendText>): Promise<SendResult> {
  const queued = await prisma.whatsAppMessage.create({
    data: {
      organizationId: target.organizationId,
      accountId: account.id,
      leadId: target.leadId ?? null,
      contactPhone: target.to,
      direction: "OUTBOUND",
      kind: input.kind,
      body: input.body,
      templateName: input.templateName ?? null,
      templateLanguage: input.templateLanguage ?? null,
      mediaMime: input.mediaMime ?? null,
      status: "QUEUED",
      sentById: target.sentById ?? null,
    },
  })
  const result = await send()
  if (result.ok) {
    const waMessageId = result.data.messages?.[0]?.id ?? null
    const message = await prisma.whatsAppMessage.update({ where: { id: queued.id }, data: { status: "SENT", waMessageId, sentAt: new Date() } })
    await prisma.whatsAppContact.update({ where: { organizationId_phone: { organizationId: target.organizationId, phone: target.to } }, data: { lastOutboundAt: new Date() } })
    return { ok: true, message }
  }
  const saved = await prisma.whatsAppMessage.update({ where: { id: queued.id }, data: { status: "FAILED", errorCode: result.code, errorMessage: result.info.message.slice(0, 500), failedAt: new Date() } })
  if (result.info.kind === "not_on_whatsapp") {
    await flagNotOnWhatsApp(target.organizationId, target.to)
    return { ok: false, code: "NOT_ON_WHATSAPP", message: result.info.message, saved }
  }
  return { ok: false, code: "FAILED", message: result.info.message, saved }
}

/** Sends a free-form message. Only allowed inside the 24 hours after the person last wrote to us. */
export async function sendWhatsAppText(target: Target & { text: string }): Promise<SendResult> {
  const text = target.text.trim()
  if (!text || text.length > 4096) return { ok: false, code: "FAILED", message: "A message must be between 1 and 4096 characters." }
  const prepared = await prepare(target)
  if (!prepared.ok) return prepared.result
  const { account, token, contact } = prepared
  if (contact.notOnWhatsAppAt) return { ok: false, code: "NOT_ON_WHATSAPP", message: describeWhatsAppError(131026).message }
  if (!windowOpen(contact.lastInboundAt)) return { ok: false, code: "WINDOW_CLOSED", message: describeWhatsAppError(131047).message }
  return record(target, account, { kind: "TEXT", body: text }, () => sendText(token, account.phoneNumberId, toWaId(target.to), text))
}

/** Sends an approved template, which is allowed at any time. */
export async function sendWhatsAppTemplate(target: Target & { name: string; language: string; components?: unknown[]; preview?: string }): Promise<SendResult> {
  const prepared = await prepare(target)
  if (!prepared.ok) return prepared.result
  const { account, token, contact } = prepared
  if (contact.notOnWhatsAppAt) return { ok: false, code: "NOT_ON_WHATSAPP", message: describeWhatsAppError(131026).message }
  return record(target, account, { kind: "TEMPLATE", body: target.preview ?? null, templateName: target.name, templateLanguage: target.language }, () =>
    sendTemplate(token, account.phoneNumberId, toWaId(target.to), { name: target.name, language: target.language, components: target.components }),
  )
}

/** Sends a photo or a document (a price list, a brochure). Only allowed inside the 24 hours after the person last wrote to us. */
export async function sendWhatsAppMedia(target: Target & { file: { bytes: Buffer; mime: string; fileName: string; type: "document" | "image" }; caption?: string }): Promise<SendResult> {
  const prepared = await prepare(target)
  if (!prepared.ok) return prepared.result
  const { account, token, contact } = prepared
  if (contact.notOnWhatsAppAt) return { ok: false, code: "NOT_ON_WHATSAPP", message: describeWhatsAppError(131026).message }
  if (!windowOpen(contact.lastInboundAt)) return { ok: false, code: "WINDOW_CLOSED", message: describeWhatsAppError(131047).message }
  const caption = target.caption?.trim().slice(0, 1024) || undefined
  const label = caption ?? target.file.fileName
  return record(target, account, { kind: target.file.type === "image" ? "IMAGE" : "DOCUMENT", body: label, mediaMime: target.file.mime }, async () => {
    const uploaded = await uploadMedia(token, account.phoneNumberId, target.file)
    if (!uploaded.ok) return uploaded
    if (!uploaded.data.id) return { ok: false as const, status: 0, code: null, info: { kind: "other" as const, message: "Meta did not return an id for the file. Try again.", retryable: true }, raw: null }
    return sendMedia(token, account.phoneNumberId, toWaId(target.to), { type: target.file.type, id: uploaded.data.id, caption, fileName: target.file.fileName })
  })
}
