import { prisma } from "@/lib/db"
import { composeCampaignEmail, validCampaignToken } from "@/lib/campaign-delivery"

export async function GET(request: Request, { params }: { params: Promise<{ recipientId: string }> }) {
  const { recipientId } = await params
  if (!validCampaignToken("view", recipientId, new URL(request.url).searchParams.get("token") || "")) return new Response("Not found", { status: 404 })
  const recipient = await prisma.campaignRecipient.findUnique({ where: { id: recipientId }, include: { campaign: { include: { email: true } } } })
  if (!recipient?.campaign.email) return new Response("Not found", { status: 404 })
  const message = composeCampaignEmail(recipient.campaign.email, recipient, recipient.campaign.name)
  return new Response(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"></head><body style="max-width:680px;margin:24px auto;padding:20px;font-family:Arial,sans-serif">${message.html}</body></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, private", "Content-Security-Policy": "default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline'; font-src 'none'; form-action 'none'" },
  })
}
