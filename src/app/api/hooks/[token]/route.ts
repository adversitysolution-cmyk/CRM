import { timingSafeEqual } from "node:crypto"
import { prisma } from "@/lib/db"
import { decrypt } from "@/lib/crypto"
import { ingestLeads } from "@/lib/ingest"
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit"
import { PayloadTooLargeError, readRequestText } from "@/lib/request-security"

const MAX_BODY_BYTES = 256 * 1024

function corsHeaders(): Record<string, string> {
  return { "Access-Control-Allow-Origin": "*" }
}

function json(body: unknown, status: number) {
  return Response.json(body, { status, headers: corsHeaders() })
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders(),
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  })
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  const source = await prisma.leadSource.findUnique({ where: { token } })
  if (!source) return json({ ok: false, error: "not_found" }, 404)
  if (source.type === "FORM") return json({ ok: false, error: "not_found" }, 404)
  return json({ status: "ready" }, 200)
}

async function parseBody(request: Request): Promise<unknown | null> {
  const contentType = request.headers.get("content-type") ?? ""
  const text = await readRequestText(request, MAX_BODY_BYTES)

  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(text)
    } catch {
      return null
    }
  }

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(text)
    const obj: Record<string, string> = {}
    for (const [key, value] of params.entries()) obj[key] = value
    return obj
  }

  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await new Request(request.url, {
        method: "POST",
        headers: request.headers,
        body: text,
      }).formData()
      const obj: Record<string, string> = {}
      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") obj[key] = value
      }
      return obj
    } catch {
      return null
    }
  }

  return null
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params

  const source = await prisma.leadSource.findUnique({ where: { token } })
  if (!source) return json({ ok: false, error: "not_found" }, 404)
  if (source.type === "FORM") return json({ ok: false, error: "not_found" }, 404)
  if (!source.active) return json({ ok: false, error: "source_paused" }, 403)

  const limited = await rateLimit(`webhook:${token}`, RATE_LIMITS.webhook.limit, RATE_LIMITS.webhook.windowMs)
  if (!limited.allowed) {
    return new Response(JSON.stringify({ ok: false, error: "rate_limited" }), {
      status: 429,
      headers: {
        "content-type": "application/json",
        "Retry-After": String(limited.retryAfterSeconds),
        ...corsHeaders(),
      },
    })
  }

  let payload: unknown
  try {
    payload = await parseBody(request)
  } catch (early) {
    if (early instanceof PayloadTooLargeError) return json({ ok: false, error: "payload_too_large" }, 413)
    return json({ ok: false, error: "invalid_body" }, 400)
  }

  if (payload === null || payload === undefined) {
    return json({ ok: false, error: "invalid_body" }, 400)
  }

  if (source.type === "GOOGLE_ADS" && source.credentialsEnc) {
    const provided =
      typeof payload === "object" && payload !== null
        ? (payload as Record<string, unknown>).google_key
        : undefined
    const storedKey = decrypt(source.credentialsEnc)
    const providedBuf = Buffer.from(typeof provided === "string" ? provided : "")
    const storedBuf = Buffer.from(storedKey)
    const valid =
      providedBuf.length === storedBuf.length && timingSafeEqual(providedBuf, storedBuf)
    if (!valid) {
      return json({ ok: false, error: "invalid_key" }, 403)
    }
  }

  try {
    const result = await ingestLeads({
      organizationId: source.organizationId,
      source,
      payload,
    })

    if (result.created === 0 && result.duplicates === 0) {
      return json({ ok: false, error: "empty_lead" }, 422)
    }

    return json(
      { ok: true, received: result.created, duplicates: result.duplicates },
      200
    )
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "webhook_ingest_error",
        organizationId: source.organizationId,
        sourceId: source.id,
        status: "error",
        error: err instanceof Error ? err.message : "unknown",
      })
    )
    return json({ ok: false, error: "server_error" }, 500)
  }
}
