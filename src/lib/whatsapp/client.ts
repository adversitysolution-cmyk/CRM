import "server-only"
import { env } from "@/lib/env"
import { describeWhatsAppError, type WhatsAppErrorInfo } from "@/lib/whatsapp/errors"

export type GraphResult<T> = { ok: true; data: T } | { ok: false; status: number; code: number | null; info: WhatsAppErrorInfo; raw: string | null }

async function graph<T>(path: string, token: string, init: { method?: "GET" | "POST" | "DELETE"; body?: unknown; timeoutMs?: number } = {}): Promise<GraphResult<T>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 12_000)
  try {
    const response = await fetch(`https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    })
    const text = await response.text()
    let json: unknown = null
    try { json = JSON.parse(text) } catch { /* not JSON */ }
    if (response.ok) return { ok: true, data: json as T }
    const error = (json as { error?: { code?: number; message?: string; error_user_msg?: string; error_data?: { details?: string } } } | null)?.error
    const code = typeof error?.code === "number" ? error.code : null
    return { ok: false, status: response.status, code, info: describeWhatsAppError(code, error?.error_user_msg ?? error?.error_data?.details ?? error?.message ?? null), raw: error?.message ?? null }
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError"
    return { ok: false, status: 0, code: null, info: { kind: "other", message: timedOut ? "Meta did not answer in time. Try again." : "Could not reach Meta. Check the connection and try again.", retryable: true }, raw: null }
  } finally {
    clearTimeout(timer)
  }
}

export type SendResponse = { messages?: { id: string }[] }

export function sendText(token: string, phoneNumberId: string, toWaId: string, body: string) {
  return graph<SendResponse>(`${phoneNumberId}/messages`, token, { method: "POST", body: { messaging_product: "whatsapp", to: toWaId, type: "text", text: { body, preview_url: false } } })
}

export function sendTemplate(token: string, phoneNumberId: string, toWaId: string, template: { name: string; language: string; components?: unknown[] }) {
  return graph<SendResponse>(`${phoneNumberId}/messages`, token, {
    method: "POST",
    body: { messaging_product: "whatsapp", to: toWaId, type: "template", template: { name: template.name, language: { code: template.language }, ...(template.components?.length ? { components: template.components } : {}) } },
  })
}

/** Hands a file to Meta and gets back the id to send it by. Meta keeps it for 30 days; we upload again each time, which is simple and cheap for files this size. */
export async function uploadMedia(token: string, phoneNumberId: string, file: { bytes: Buffer; mime: string; fileName: string }): Promise<GraphResult<{ id?: string }>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 40_000)
  try {
    const form = new FormData()
    form.set("messaging_product", "whatsapp")
    form.set("type", file.mime)
    form.set("file", new Blob([new Uint8Array(file.bytes)], { type: file.mime }), file.fileName)
    const response = await fetch(`https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${phoneNumberId}/media`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form, signal: controller.signal, cache: "no-store" })
    const text = await response.text()
    let json: unknown = null
    try { json = JSON.parse(text) } catch { /* not JSON */ }
    if (response.ok) return { ok: true, data: json as { id?: string } }
    const error = (json as { error?: { code?: number; message?: string; error_user_msg?: string } } | null)?.error
    const code = typeof error?.code === "number" ? error.code : null
    return { ok: false, status: response.status, code, info: describeWhatsAppError(code, error?.error_user_msg ?? error?.message ?? null), raw: error?.message ?? null }
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError"
    return { ok: false, status: 0, code: null, info: { kind: "other", message: timedOut ? "Meta did not accept the file in time. Try again." : "Could not reach Meta. Check the connection and try again.", retryable: true }, raw: null }
  } finally {
    clearTimeout(timer)
  }
}

/** A photo or document, sent by the id from uploadMedia. Like any free message it only works inside the 24 hours after the customer wrote. */
export function sendMedia(token: string, phoneNumberId: string, toWaId: string, media: { type: "document" | "image"; id: string; caption?: string; fileName?: string }) {
  const payload = media.type === "document"
    ? { id: media.id, ...(media.caption ? { caption: media.caption } : {}), ...(media.fileName ? { filename: media.fileName } : {}) }
    : { id: media.id, ...(media.caption ? { caption: media.caption } : {}) }
  return graph<SendResponse>(`${phoneNumberId}/messages`, token, { method: "POST", body: { messaging_product: "whatsapp", to: toWaId, type: media.type, [media.type]: payload } })
}

export type PhoneNumberInfo = { display_phone_number?: string; verified_name?: string; quality_rating?: string; code_verification_status?: string; messaging_limit_tier?: string; id?: string }

export function getPhoneNumber(token: string, phoneNumberId: string) {
  return graph<PhoneNumberInfo>(`${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status,messaging_limit_tier`, token)
}

export type WabaPhone = { id?: string; display_phone_number?: string; verified_name?: string }

/** The phone numbers that belong to a WhatsApp Business Account. Used to confirm an owner pasted matching IDs. */
export function listWabaPhoneNumbers(token: string, wabaId: string) {
  return graph<{ data?: WabaPhone[] }>(`${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name&limit=100`, token)
}

/** Makes this token's Meta app receive the account's webhooks. */
export function subscribeAppToWaba(token: string, wabaId: string) {
  return graph<{ success?: boolean }>(`${wabaId}/subscribed_apps`, token, { method: "POST", body: {} })
}

export type TokenInspection =
  | { ok: true; appId: string; scopes: string[]; expiresAt: number | null }
  | { ok: false; reason: "token_invalid" | "secret_wrong" | "unavailable" }

/**
 * Asks Meta which app a token belongs to and what it may do, using the app secret to prove we hold it. A wrong secret or a dead token
 * is told apart from "Meta would not tell us", which must never block someone with a working setup.
 */
export async function inspectToken(token: string, appSecret: string): Promise<TokenInspection> {
  const app = await graph<{ id?: string }>("app", token)
  if (!app.ok) return { ok: false, reason: app.info.kind === "auth" ? "token_invalid" : "unavailable" }
  const appId = app.data.id
  if (!appId) return { ok: false, reason: "unavailable" }
  const debug = await graph<{ data?: { is_valid?: boolean; app_id?: string; scopes?: string[]; expires_at?: number } }>(`debug_token?input_token=${encodeURIComponent(token)}`, `${appId}|${appSecret}`)
  if (!debug.ok) return { ok: false, reason: debug.info.kind === "auth" || debug.code === 190 || debug.code === 101 ? "secret_wrong" : "unavailable" }
  const data = debug.data.data
  if (!data || data.is_valid === false) return { ok: false, reason: "token_invalid" }
  if (data.app_id && data.app_id !== appId) return { ok: false, reason: "secret_wrong" }
  return { ok: true, appId, scopes: data.scopes ?? [], expiresAt: typeof data.expires_at === "number" && data.expires_at > 0 ? data.expires_at : null }
}

export type PhoneDetails = { id?: string; display_phone_number?: string; verified_name?: string; quality_rating?: string; messaging_limit_tier?: string; code_verification_status?: string; status?: string; name_status?: string }

/** Everything Meta says about a number that decides whether it can be used. */
export function getPhoneDetails(token: string, phoneNumberId: string) {
  return graph<PhoneDetails>(`${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,messaging_limit_tier,code_verification_status,status,name_status`, token)
}

export type WabaDetails = { id?: string; name?: string; account_review_status?: string; business_verification_status?: string }

export function getWabaDetails(token: string, wabaId: string) {
  return graph<WabaDetails>(`${wabaId}?fields=id,name,account_review_status,business_verification_status`, token)
}

/** The Meta apps that currently receive this account's webhooks. */
export function listSubscribedApps(token: string, wabaId: string) {
  return graph<{ data?: { whatsapp_business_api_data?: { id?: string } }[] }>(`${wabaId}/subscribed_apps`, token)
}

export type MetaTemplate = { id?: string; name?: string; language?: string; status?: string; category?: string; components?: unknown; rejected_reason?: string; quality_score?: { score?: string } }

/** Every template on the WhatsApp account, following Meta's pages (up to a sensible cap). */
export async function listTemplates(token: string, wabaId: string): Promise<GraphResult<MetaTemplate[]>> {
  const out: MetaTemplate[] = []
  let path: string | null = `${wabaId}/message_templates?fields=id,name,language,status,category,components,rejected_reason,quality_score&limit=100`
  for (let page = 0; page < 10 && path; page++) {
    const result: GraphResult<{ data?: MetaTemplate[]; paging?: { next?: string } }> = await graph(path, token)
    if (!result.ok) return result
    out.push(...(result.data.data ?? []))
    const next: string | undefined = result.data.paging?.next
    path = next ? next.replace(/^https:\/\/graph\.facebook\.com\/[^/]+\//, "") : null
  }
  return { ok: true, data: out }
}

export function createTemplate(token: string, wabaId: string, body: { name: string; language: string; category: string; components: unknown[] }) {
  return graph<{ id?: string; status?: string; category?: string }>(`${wabaId}/message_templates`, token, { method: "POST", body, timeoutMs: 20_000 })
}

/** Deletes one language of a template (passing the id keeps its other languages). */
export function deleteTemplate(token: string, wabaId: string, name: string, metaTemplateId: string | null) {
  const query = `name=${encodeURIComponent(name)}${metaTemplateId ? `&hsm_id=${encodeURIComponent(metaTemplateId)}` : ""}`
  return graph<{ success?: boolean }>(`${wabaId}/message_templates?${query}`, token, { method: "DELETE" })
}
