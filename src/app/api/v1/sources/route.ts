import { authenticateApiKey } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit"
import { logApiRequest } from "@/lib/api-log"

export async function GET(request: Request) {
  const startedAt = Date.now()
  const auth = await authenticateApiKey(request)
  if (!auth.ok) {
    return Response.json(
      { ok: false, error: auth.error, message: auth.message },
      { status: auth.status }
    )
  }

  const finish = (status: number) =>
    logApiRequest({
      organizationId: auth.organization.id,
      apiKeyId: auth.apiKeyId,
      method: "GET",
      path: "/api/v1/sources",
      statusCode: status,
      latencyMs: Date.now() - startedAt,
    })

  const limited = await rateLimit(`api:${auth.organization.id}`, RATE_LIMITS.api.limit, RATE_LIMITS.api.windowMs)
  if (!limited.allowed) {
    finish(429)
    return Response.json(
      { ok: false, error: "rate_limited", message: "Too many requests" },
      { status: 429 }
    )
  }

  const sources = await prisma.leadSource.findMany({
    where: { organizationId: auth.organization.id },
    include: { _count: { select: { leads: true } } },
    orderBy: { createdAt: "desc" },
  })

  finish(200)
  return Response.json({
    ok: true,
    data: sources.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      active: s.active,
      leadCount: s._count.leads,
    })),
  })
}
