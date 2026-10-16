import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/db"
import { validCampaignToken } from "@/lib/campaign-delivery"
import { parseCampaignSettings } from "@/lib/campaign-settings"
import { sanitizeCampaignHtml } from "@/lib/campaign-design-sanitize"

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string }> }

async function sharedCampaign(props: Props) {
  const { id } = await props.params
  const { token } = await props.searchParams
  if (!validCampaignToken("share", id, token || "")) return null
  return prisma.campaign.findFirst({ where: { id, channel: "EMAIL", status: { in: ["SENT", "COMPLETED", "FAILED"] } }, include: { email: true } })
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const campaign = await sharedCampaign(props)
  if (!campaign?.email) return { title: "Campaign not found", robots: { index: false } }
  const share = parseCampaignSettings(campaign.email.settings)
  const title = share.shareTitle || campaign.name
  const description = share.shareDescription || campaign.email.previewText || "View this email campaign"
  return { title, description, robots: { index: false }, openGraph: {
    title, description, type: "article", ...(share.shareImageUrl ? { images: [{ url: share.shareImageUrl }] } : {}),
  } }
}

export default async function SharedCampaignPage(props: Props) {
  const campaign = await sharedCampaign(props)
  if (!campaign?.email?.html) notFound()
  const share = parseCampaignSettings(campaign.email.settings)
  return <div className="min-h-screen bg-[#F5F8FF] px-4 py-10 text-foreground"><div className="mx-auto max-w-2xl"><div className="mb-6 border-b border-[#DCE3F5] pb-5"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">Shared campaign</p><h1 className="mt-2 text-2xl font-bold tracking-tight">{share.shareTitle || campaign.name}</h1>{share.shareDescription && <p className="mt-2 text-sm text-neutral-600">{share.shareDescription}</p>}</div><article className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-sm sm:p-10" dangerouslySetInnerHTML={{ __html: sanitizeCampaignHtml(campaign.email.html) }} /></div></div>
}
