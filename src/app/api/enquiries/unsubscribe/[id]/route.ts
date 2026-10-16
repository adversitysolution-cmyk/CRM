import { prisma } from "@/lib/db"
import { campaignPublicBase, validCampaignToken } from "@/lib/campaign-delivery"
import { escapeHtml } from "@/lib/html"

function page(title: string, body: string) {
  return new Response(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body style="font:16px/1.5 Arial,sans-serif;background:#f5f8ff;color:#0b1020;margin:0;padding:40px 16px"><main style="max-width:460px;margin:auto;background:#fff;border:1px solid #dce3f5;border-radius:18px;padding:30px"><h1 style="font-size:24px">${escapeHtml(title)}</h1>${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, private", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'" } },
  )
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const token = new URL(request.url).searchParams.get("token") || ""
  if (!validCampaignToken("enquiry-unsub", id, token)) return new Response("Not found", { status: 404 })
  return page("Unsubscribe from emails", `<p>Stop receiving emails from this business, including when something you asked about arrives.</p><form method="post" action="${campaignPublicBase()}/api/enquiries/unsubscribe/${encodeURIComponent(id)}?token=${token}"><button style="background:#1212c8;color:white;border:0;border-radius:10px;padding:12px 18px;cursor:pointer">Confirm unsubscribe</button></form>`)
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const token = new URL(request.url).searchParams.get("token") || ""
  if (!validCampaignToken("enquiry-unsub", id, token)) return new Response("Not found", { status: 404 })
  const row = await prisma.productEnquiry.findUnique({ where: { id }, select: { organizationId: true, emailNormalized: true } })
  if (!row?.emailNormalized) return new Response("Not found", { status: 404 })
  await prisma.$transaction([
    prisma.campaignSuppression.upsert({
      where: { organizationId_emailNormalized: { organizationId: row.organizationId, emailNormalized: row.emailNormalized } },
      create: { organizationId: row.organizationId, emailNormalized: row.emailNormalized, reason: "UNSUBSCRIBED" },
      update: {},
    }),
    prisma.emailConsent.upsert({
      where: { organizationId_emailNormalized: { organizationId: row.organizationId, emailNormalized: row.emailNormalized } },
      create: { organizationId: row.organizationId, emailNormalized: row.emailNormalized, status: "UNSUBSCRIBED", confirmedAt: new Date() },
      update: { status: "UNSUBSCRIBED", confirmedAt: new Date() },
    }),
  ])
  return page("You are unsubscribed", "<p>You will no longer receive emails from this business.</p>")
}
