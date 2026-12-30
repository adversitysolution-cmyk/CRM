import { authenticateApiKey } from "@/lib/auth"
import { buildLeadOnboardingPayload } from "@/lib/lead-payload"
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit"
import { logApiRequest } from "@/lib/api-log"

function errorResponse(status: number, error: string, message: string) {
  return Response.json({ ok: false, error, message }, { status })
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now()
  const auth = await authenticateApiKey(request)
  if (!auth.ok) return errorResponse(auth.status, auth.error, auth.message)

  const { id } = await params

  const finish = (status: number) =>
    logApiRequest({
      organizationId: auth.organization.id,
      apiKeyId: auth.apiKeyId,
      method: "GET",
      path: "/api/v1/leads/[id]",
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

  const data = await buildLeadOnboardingPayload(id, auth.organization.id)
  if (!data) {
    finish(404)
    return errorResponse(404, "not_found", "No lead with that ID in this organization")
  }

  finish(200)
  return Response.json({ ok: true, data })
}
