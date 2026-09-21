import { createHmac, timingSafeEqual } from "node:crypto"
import { env } from "@/lib/env"

export function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false
  const expectedHex = createHmac("sha256", env.META_APP_SECRET)
    .update(rawBody, "utf8")
    .digest("hex")
  const expected = Buffer.from(`sha256=${expectedHex}`)
  const actual = Buffer.from(signatureHeader)
  if (expected.length !== actual.length) return false
  return timingSafeEqual(expected, actual)
}

export type MetaLeadgenChange = {
  leadgenId: string
  pageId: string
  formId?: string
  adId?: string
  adgroupId?: string
}

export function parseMetaLeadgenEvents(body: unknown): MetaLeadgenChange[] {
  const events: MetaLeadgenChange[] = []
  if (typeof body !== "object" || body === null) return events
  const entries = (body as { entry?: unknown[] }).entry
  if (!Array.isArray(entries)) return events

  for (const entry of entries) {
    if (typeof entry !== "object" || entry === null) continue
    const changes = (entry as { changes?: unknown[] }).changes
    if (!Array.isArray(changes)) continue
    for (const change of changes) {
      if (typeof change !== "object" || change === null) continue
      const c = change as { field?: string; value?: Record<string, unknown> }
      if (c.field !== "leadgen" || !c.value) continue
      const value = c.value
      if (typeof value.leadgen_id !== "string" || typeof value.page_id !== "string") continue
      events.push({
        leadgenId: value.leadgen_id,
        pageId: value.page_id,
        formId: typeof value.form_id === "string" ? value.form_id : undefined,
        adId: typeof value.ad_id === "string" ? value.ad_id : undefined,
        adgroupId: typeof value.adgroup_id === "string" ? value.adgroup_id : undefined,
      })
    }
  }
  return events
}

export type MetaLeadData = {
  id: string
  created_time?: string
  field_data?: { name: string; values: string[] }[]
}

export async function fetchMetaLead(leadgenId: string, accessToken: string): Promise<MetaLeadData> {
  const url = `https://graph.facebook.com/${env.META_GRAPH_VERSION}/${leadgenId}?access_token=${encodeURIComponent(accessToken)}`
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) {
      throw new Error(`Meta Graph API returned ${res.status}`)
    }
    return (await res.json()) as MetaLeadData
  } finally {
    clearTimeout(timeout)
  }
}

export async function validateMetaPage(pageId: string, accessToken: string) {
  const url = `https://graph.facebook.com/${env.META_GRAPH_VERSION}/${pageId}?fields=id,name&access_token=${encodeURIComponent(accessToken)}`
  const res = await fetch(url)
  if (!res.ok) return null
  return (await res.json()) as { id: string; name: string }
}

export async function subscribePageToLeadgen(pageId: string, accessToken: string) {
  const url = `https://graph.facebook.com/${env.META_GRAPH_VERSION}/${pageId}/subscribed_apps?subscribed_fields=leadgen&access_token=${encodeURIComponent(accessToken)}`
  const res = await fetch(url, { method: "POST" })
  return res.ok
}
