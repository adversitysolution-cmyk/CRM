import { campaignPublicBase, validCampaignToken } from "@/lib/campaign-delivery"
import { escapeHtml } from "@/lib/html"
import { unsubscribeJourneyMessage } from "@/lib/journeys/tracking"

function page(title: string, body: string) {
  return new Response(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body style="font:16px/1.5 Arial,sans-serif;background:#faf8f5;color:#171717;margin:0;padding:40px 16px"><main style="max-width:460px;margin:auto;background:#fff;border:1px solid #e2dfd8;border-radius:18px;padding:30px"><h1 style="font-size:24px">${escapeHtml(title)}</h1>${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, private", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'" } },
  )
}

// GET only shows a confirmation button; mail scanners that prefetch links
// can't unsubscribe anyone. The POST (also used by one-click unsubscribe) does it.
export async function GET(request: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params
  const token = new URL(request.url).searchParams.get("token") || ""
  if (!validCampaignToken("junsub", messageId, token)) return new Response("Not found", { status: 404 })
  return page("Unsubscribe from emails", `<p>Stop receiving emails from this workspace.</p><form method="post" action="${campaignPublicBase()}/api/journeys/unsubscribe/${encodeURIComponent(messageId)}?token=${token}"><button style="background:#171717;color:white;border:0;border-radius:10px;padding:12px 18px;cursor:pointer">Confirm unsubscribe</button></form>`)
}

export async function POST(request: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params
  const token = new URL(request.url).searchParams.get("token") || ""
  if (!validCampaignToken("junsub", messageId, token)) return new Response("Not found", { status: 404 })
  if (!await unsubscribeJourneyMessage(messageId)) return new Response("Not found", { status: 404 })
  return page("You are unsubscribed", "<p>You will no longer receive emails from this workspace.</p>")
}
