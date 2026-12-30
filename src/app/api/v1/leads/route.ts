import { z } from "zod"
import { authenticateApiKey } from "@/lib/auth"
import { listLeadsCursor, listLeadsForExport } from "@/lib/queries/leads"
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit"
import { buildLeadsWorkbook, leadsFileName } from "@/lib/export/xlsx"
import { buildLeadsCsv } from "@/lib/export/csv"
import { ingestLeads } from "@/lib/ingest"
import { logApiRequest } from "@/lib/api-log"
import { PayloadTooLargeError, readRequestText } from "@/lib/request-security"

const MAX_BODY_BYTES = 1024 * 1024

function errorResponse(status: number, error: string, message: string) {
  return Response.json({ ok: false, error, message }, { status })
}

function encodeCursor(receivedAt: Date, id: string): string {
  return Buffer.from(`${receivedAt.toISOString()}|${id}`).toString("base64url")
}

function decodeCursor(cursor: string): { receivedAt: Date; id: string } | null {
  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf8")
    const [iso, id] = decoded.split("|")
    if (!iso || !id) return null
    return { receivedAt: new Date(iso), id }
  } catch {
    return null
  }
}

export async function GET(request: Request) {
  const startedAt = Date.now()
  const auth = await authenticateApiKey(request)
  if (!auth.ok) return errorResponse(auth.status, auth.error, auth.message)

  const finish = (status: number) =>
    logApiRequest({
      organizationId: auth.organization.id,
      apiKeyId: auth.apiKeyId,
      method: "GET",
      path: "/api/v1/leads",
      statusCode: status,
      latencyMs: Date.now() - startedAt,
    })

  const limited = await rateLimit(`api:${auth.organization.id}`, RATE_LIMITS.api.limit, RATE_LIMITS.api.windowMs)
  if (!limited.allowed) {
    finish(429)
    return new Response(
      JSON.stringify({ ok: false, error: "rate_limited", message: "Too many requests" }),
      {
        status: 429,
        headers: { "content-type": "application/json", "Retry-After": String(limited.retryAfterSeconds) },
      }
    )
  }

  const url = new URL(request.url)
  const format = url.searchParams.get("format") ?? "json"
  const from = url.searchParams.get("from")
  const to = url.searchParams.get("to")
  const source = url.searchParams.get("source")
  const q = url.searchParams.get("q")
  const filters = { from, to, source, q }

  if (format === "xlsx" || format === "csv") {
    const result = await listLeadsForExport({
      organizationId: auth.organization.id,
      timeZone: auth.organization.timezone,
      filters,
    })
    if (result.tooMany) {
      finish(422)
      return errorResponse(
        422,
        "too_many_rows",
        "More than 50,000 rows match this filter. Narrow the date range."
      )
    }

    const fileName = leadsFileName(auth.organization.name, from, to, format)

    if (format === "xlsx") {
      const buffer = await buildLeadsWorkbook({
        organization: auth.organization,
        leads: result.leads,
        filters,
      })
      finish(200)
      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${fileName}"`,
        },
      })
    }

    const csv = buildLeadsCsv({ organization: auth.organization, leads: result.leads })
    finish(200)
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    })
  }

  const limitParam = Number(url.searchParams.get("limit") ?? "100")
  const limit = Math.min(1000, Math.max(1, Number.isFinite(limitParam) ? limitParam : 100))
  const cursorParam = url.searchParams.get("cursor")
  const cursor = cursorParam ? decodeCursor(cursorParam) : null

  const leads = await listLeadsCursor({
    organizationId: auth.organization.id,
    timeZone: auth.organization.timezone,
    filters,
    cursor,
    limit,
  })

  const data = leads.map((lead) => ({
    id: lead.id,
    receivedAt: lead.receivedAt.toISOString(),
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    source: lead.source
      ? { id: lead.source.id, type: lead.source.type, name: lead.source.name }
      : { id: null, type: lead.sourceType, name: lead.sourceName },
    data: lead.data,
  }))

  const nextCursor =
    leads.length === limit
      ? encodeCursor(leads[leads.length - 1].receivedAt, leads[leads.length - 1].id)
      : null

  finish(200)
  return Response.json({ ok: true, data, nextCursor })
}

const leadSchema = z.record(z.string(), z.unknown())
const postSchema = z.union([leadSchema, z.array(leadSchema).max(500, "At most 500 leads may be submitted at once")])

export async function POST(request: Request) {
  const startedAt = Date.now()
  const auth = await authenticateApiKey(request)
  if (!auth.ok) return errorResponse(auth.status, auth.error, auth.message)

  const finish = (status: number) =>
    logApiRequest({
      organizationId: auth.organization.id,
      apiKeyId: auth.apiKeyId,
      method: "POST",
      path: "/api/v1/leads",
      statusCode: status,
      latencyMs: Date.now() - startedAt,
    })

  const limited = await rateLimit(`api:${auth.organization.id}`, RATE_LIMITS.api.limit, RATE_LIMITS.api.windowMs)
  if (!limited.allowed) {
    finish(429)
    return errorResponse(429, "rate_limited", "Too many requests")
  }

  let body: unknown
  try {
    const text = await readRequestText(request, MAX_BODY_BYTES)
    body = JSON.parse(text)
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      finish(413)
      return errorResponse(413, "payload_too_large", "Request body must be 1 MB or smaller")
    }
    finish(400)
    return errorResponse(400, "invalid_body", "Body must be valid JSON")
  }

  const parsed = postSchema.safeParse(body)
  if (!parsed.success) {
    finish(400)
    return errorResponse(400, "invalid_body", "Body must be a lead object or an array of lead objects")
  }

  const bodyObj = Array.isArray(body) ? {} : (body as Record<string, unknown>)
  const sourceNameRaw = typeof bodyObj.source === "string" ? bodyObj.source : "API"
  const sourceName = sourceNameRaw.slice(0, 80)

  const result = await ingestLeads({
    organizationId: auth.organization.id,
    source: { type: "API", name: sourceName, id: null },
    payload: parsed.data,
  })

  finish(201)
  return Response.json(
    { ok: true, created: result.created, duplicates: result.duplicates, ids: result.ids },
    { status: 201 }
  )
}
