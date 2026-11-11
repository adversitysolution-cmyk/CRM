import { validCampaignToken } from "@/lib/campaign-delivery"
import { recordJourneyMessageEvent } from "@/lib/journeys/tracking"

export async function GET(request: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params
  const query = new URL(request.url).searchParams
  const target = query.get("url") || ""
  const token = query.get("token") || ""
  let destination: URL
  try { destination = new URL(target) } catch { return new Response("Invalid link", { status: 400 }) }
  // The signature covers the destination, so this can't be used as an open redirect.
  if (!["http:", "https:"].includes(destination.protocol) || !validCampaignToken("jclick", messageId, token, target)) {
    return new Response("Invalid link", { status: 400 })
  }
  await recordJourneyMessageEvent(messageId, "CLICKED", destination.toString())
  return Response.redirect(destination, 302)
}
