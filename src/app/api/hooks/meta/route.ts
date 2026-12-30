import { env } from "@/lib/env"
import { prisma } from "@/lib/db"
import { decrypt } from "@/lib/crypto"
import { verifyMetaSignature, parseMetaLeadgenEvents, fetchMetaLead } from "@/lib/meta"
import { ingestLeads } from "@/lib/ingest"
import { rateLimit, RATE_LIMITS, getClientIp } from "@/lib/rate-limit"
import { PayloadTooLargeError, readRequestText } from "@/lib/request-security"

const MAX_BODY_BYTES = 256 * 1024

export async function GET(request: Request) {
  const url = new URL(request.url)
  const mode = url.searchParams.get("hub.mode")
  const verifyToken = url.searchParams.get("hub.verify_token")
  const challenge = url.searchParams.get("hub.challenge")

  if (mode === "subscribe" && verifyToken === env.META_VERIFY_TOKEN && challenge) {
    return new Response(challenge, { status: 200 })
  }
  return new Response("Forbidden", { status: 403 })
}

export async function POST(request: Request) {
  const limited = await rateLimit(
    `meta:${getClientIp(request)}`,
    RATE_LIMITS.meta.limit,
    RATE_LIMITS.meta.windowMs
  )
  if (!limited.allowed) {
    return Response.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
    )
  }

  let rawBody: string
  try {
    rawBody = await readRequestText(request, MAX_BODY_BYTES)
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return Response.json({ ok: false, error: "payload_too_large" }, { status: 413 })
    }
    return Response.json({ ok: false, error: "invalid_body" }, { status: 400 })
  }
  const signature = request.headers.get("x-hub-signature-256")

  if (!verifyMetaSignature(rawBody, signature)) {
    return Response.json({ ok: false, error: "invalid_signature" }, { status: 403 })
  }

  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return Response.json({ ok: false, error: "invalid_body" }, { status: 400 })
  }

  const events = parseMetaLeadgenEvents(body)

  for (const event of events) {
    const source = await prisma.leadSource.findFirst({
      where: { type: "META_LEAD_ADS", externalRef: event.pageId, active: true },
    })
    if (!source || !source.credentialsEnc) continue

    try {
      const accessToken = decrypt(source.credentialsEnc)
      const lead = await fetchMetaLead(event.leadgenId, accessToken)

      const fieldData = (lead.field_data ?? []).reduce<Record<string, unknown>>(
        (acc, f) => {
          acc[f.name] = f.values
          return acc
        },
        {}
      )

      await ingestLeads({
        organizationId: source.organizationId,
        source,
        payload: { ...fieldData, id: event.leadgenId },
        extraData: {
          meta_form_id: event.formId ?? "",
          meta_ad_id: event.adId ?? "",
          meta_adgroup_id: event.adgroupId ?? "",
          meta_created_time: lead.created_time ?? "",
        },
      })
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "meta_graph_fetch_error",
          organizationId: source.organizationId,
          sourceId: source.id,
          status: "error",
          error: err instanceof Error ? err.message : "unknown",
        })
      )
      return Response.json({ ok: false, error: "graph_fetch_failed" }, { status: 500 })
    }
  }

  return Response.json({ ok: true }, { status: 200 })
}
