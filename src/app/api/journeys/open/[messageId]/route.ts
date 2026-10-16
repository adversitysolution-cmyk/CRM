import { validCampaignToken } from "@/lib/campaign-delivery"
import { recordJourneyMessageEvent } from "@/lib/journeys/tracking"

const pixel = Buffer.from("R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=", "base64")

export async function GET(request: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params
  const token = new URL(request.url).searchParams.get("token") || ""
  if (validCampaignToken("jopen", messageId, token)) await recordJourneyMessageEvent(messageId, "OPENED")
  return new Response(pixel, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, private" } })
}
