import { validCampaignToken } from "@/lib/campaign-delivery"
import { recordCampaignEvent } from "@/lib/campaign-tracking"

const pixel = Buffer.from("R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=", "base64")
export async function GET(request: Request, { params }: { params: Promise<{ recipientId: string }> }) {
  const { recipientId } = await params
  const token = new URL(request.url).searchParams.get("token") || ""
  if (validCampaignToken("open", recipientId, token)) await recordCampaignEvent(recipientId, "OPENED")
  return new Response(pixel, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, private" } })
}
