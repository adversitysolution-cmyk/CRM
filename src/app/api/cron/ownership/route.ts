import { isAuthorizedCronRequest } from "@/lib/cron-auth"
import { runOwnershipChecks } from "@/lib/ownership"

export const dynamic = "force-dynamic"

/** Every minute or so: gives unowned leads an owner, chases late replies, and nudges about overnight messages. */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  return Response.json({ ok: true, ...(await runOwnershipChecks()) })
}
