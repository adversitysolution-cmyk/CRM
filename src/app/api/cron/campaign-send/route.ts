import { isAuthorizedCronRequest } from "@/lib/cron-auth"
import { dispatchDueCampaigns } from "@/lib/campaign-send"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  const results = await dispatchDueCampaigns()
  return Response.json({ ok: true, campaigns: results.length, sent: results.reduce((sum, row) => sum + row.sent, 0), failed: results.reduce((sum, row) => sum + row.failed, 0) })
}
