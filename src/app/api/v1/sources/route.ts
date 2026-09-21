import { authenticateApiKey } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit"

export async function GET(request: Request) {
  const auth = await authenticateApiKey(request)
  if (!auth.ok) {
    return Response.json(
      { ok: false, error: auth.error, message: auth.message },
      { status: auth.status }
    )
  }

  const limited = rateLimit(`api:${auth.organization.id}`, RATE_LIMITS.api.limit, RATE_LIMITS.api.windowMs)
  if (!limited.allowed) {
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
