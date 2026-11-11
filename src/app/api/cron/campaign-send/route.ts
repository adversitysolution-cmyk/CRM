import { isAuthorizedCronRequest } from "@/lib/cron-auth"
import { dispatchDueCampaigns } from "@/lib/campaign-send"
import { dispatchWhatsAppCampaigns } from "@/lib/whatsapp/campaign-service"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  const results = await dispatchDueCampaigns()
  // WhatsApp campaigns ride on the same half-minute worker. A problem there must never stop email campaigns, so it is caught.
  const whatsapp = await dispatchWhatsAppCampaigns().catch((error) => {
    console.error(JSON.stringify({ event: "whatsapp_campaign_dispatch_failed", error: error instanceof Error ? error.message : "unknown" }))
    return []
  })
  return Response.json({ ok: true, campaigns: results.length, sent: results.reduce((sum, row) => sum + row.sent, 0), failed: results.reduce((sum, row) => sum + row.failed, 0), whatsapp: { campaigns: whatsapp.length, sent: whatsapp.reduce((sum, row) => sum + row.sent, 0), failed: whatsapp.reduce((sum, row) => sum + row.failed, 0) } })
}
