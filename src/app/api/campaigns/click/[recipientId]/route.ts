import { validCampaignToken } from "@/lib/campaign-delivery"
import { recordCampaignEvent } from "@/lib/campaign-tracking"

export async function GET(request: Request, { params }: { params: Promise<{ recipientId: string }> }) {
  const { recipientId } = await params
  const query = new URL(request.url).searchParams
  const target = query.get("url") || ""
  const token = query.get("token") || ""
  let destination: URL
  try { destination = new URL(target) } catch { return new Response("Invalid link", { status: 400 }) }
  if (!["http:", "https:"].includes(destination.protocol) || !validCampaignToken("click", recipientId, token, target)) {
    return new Response("Invalid link", { status: 400 })
  }
  await recordCampaignEvent(recipientId, "CLICKED", target)
  return Response.redirect(destination, 302)
}
