import { prisma } from "@/lib/db"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { PayloadTooLargeError, readRequestText } from "@/lib/request-security"
import { hostAllowed, isTrackingKey, isVisitorKey, normalizeHost } from "@/lib/site-tracking-rules"
import { identifyByContact, recordPageView } from "@/lib/site-tracking"

const MAX_BODY_BYTES = 8 * 1024

function headersFor(origin: string | null) {
  return { "Cache-Control": "no-store", ...(origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}) }
}

export function OPTIONS(request: Request) {
  const origin = request.headers.get("origin")
  return new Response(null, { status: 204, headers: { ...headersFor(origin), "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } })
}

/**
 * The website snippet reports here. The sender must be a site the company listed: the browser's Origin header is checked against that list,
 * so a stranger's page cannot fill a company's visitor list. Answers are always empty, so nothing is learnt by probing.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  const originHost = origin ? normalizeHost(origin) : null
  if (!originHost) return new Response(null, { status: 400, headers: headersFor(null) })
  const reply = (status: number) => new Response(null, { status, headers: headersFor(origin) })

  let body: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(await readRequestText(request, MAX_BODY_BYTES))
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply(400)
    body = parsed as Record<string, unknown>
  } catch (error) {
    return reply(error instanceof PayloadTooLargeError ? 413 : 400)
  }
  if (!isTrackingKey(body.k) || !isVisitorKey(body.v)) return reply(400)

  const ip = getClientIp(request)
  if (!(await rateLimit(`track:${body.k}:${ip}`, 120, 60_000)).allowed) return reply(429)

  const organization = await prisma.organization.findUnique({ where: { trackingKey: body.k }, select: { id: true, timezone: true, trackingDomains: true, subscriptionStatus: true } })
  if (!organization || organization.subscriptionStatus === "SUSPENDED" || !hostAllowed(organization.trackingDomains, originHost)) return reply(403)

  if (body.t === "identify") {
    if (!(await rateLimit(`track-id:${body.k}:${body.v}`, 10, 10 * 60_000)).allowed) return reply(429)
    await identifyByContact(organization, body.v, { email: body.email, phone: body.phone })
  } else if (body.t === "view") {
    await recordPageView(organization, { visitorKey: body.v, url: body.url, title: body.title, referrer: body.ref, utmSource: body.utm, linkToken: body.lhv })
  } else {
    return reply(400)
  }
  return reply(204)
}
