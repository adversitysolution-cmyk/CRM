import { isAuthorizedCronRequest } from "@/lib/cron-auth"
import { runDueEnrollments } from "@/lib/journeys/engine"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  const result = await runDueEnrollments()
  return Response.json({ ok: true, ...result })
}
