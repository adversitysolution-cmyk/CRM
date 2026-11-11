import { prisma } from "@/lib/db"
import { campaignPublicBase, validCampaignToken } from "@/lib/campaign-delivery"
import { escapeHtml } from "@/lib/html"

function page(title: string, body: string) {
  return new Response(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body style="font:16px/1.5 Arial,sans-serif;background:#f5f8ff;color:#0b1020;margin:0;padding:40px 16px"><main style="max-width:460px;margin:auto;background:#fff;border:1px solid #dce3f5;border-radius:18px;padding:30px"><h1 style="font-size:24px">${escapeHtml(title)}</h1>${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, private", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'" } },
  )
}

export async function GET(request: Request, { params }: { params: Promise<{ recipientId: string }> }) {
  const { recipientId } = await params
  const token = new URL(request.url).searchParams.get("token") || ""
  if (!validCampaignToken("stock-unsub", recipientId, token)) return new Response("Not found", { status: 404 })
  return page(
    "Unsubscribe from emails",
    `<p>Stop receiving emails from this business, including back-in-stock alerts.</p><form method="post" action="${campaignPublicBase()}/api/stock-alerts/unsubscribe/${encodeURIComponent(recipientId)}?token=${token}"><button style="background:#1212c8;color:white;border:0;border-radius:10px;padding:12px 18px;cursor:pointer">Confirm unsubscribe</button></form>`,
  )
}

export async function POST(request: Request, { params }: { params: Promise<{ recipientId: string }> }) {
  const { recipientId } = await params
  const token = new URL(request.url).searchParams.get("token") || ""
  if (!validCampaignToken("stock-unsub", recipientId, token)) return new Response("Not found", { status: 404 })
  const recipient = await prisma.stockAlertRecipient.findUnique({ where: { id: recipientId }, select: { organizationId: true, emailNormalized: true } })
  if (!recipient) return new Response("Not found", { status: 404 })
  await prisma.$transaction([
    prisma.campaignSuppression.upsert({
      where: { organizationId_emailNormalized: { organizationId: recipient.organizationId, emailNormalized: recipient.emailNormalized } },
      create: { organizationId: recipient.organizationId, emailNormalized: recipient.emailNormalized, reason: "UNSUBSCRIBED" },
      update: {},
    }),
    prisma.emailConsent.upsert({
      where: { organizationId_emailNormalized: { organizationId: recipient.organizationId, emailNormalized: recipient.emailNormalized } },
      create: { organizationId: recipient.organizationId, emailNormalized: recipient.emailNormalized, status: "UNSUBSCRIBED", confirmedAt: new Date() },
      update: { status: "UNSUBSCRIBED", confirmedAt: new Date() },
    }),
  ])
  return page("You are unsubscribed", "<p>You will no longer receive emails from this business.</p>")
}
