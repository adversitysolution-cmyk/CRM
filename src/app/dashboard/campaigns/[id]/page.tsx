import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getEmailCampaign, getEmailCampaignReport } from "@/lib/queries/campaigns"
import { audienceSchema, emptyAudience } from "@/lib/campaign-audience-schema"
import { designSchema, emptyDesign } from "@/lib/campaign-design"
import { EmailCampaignWorkspace } from "@/components/campaigns/email-campaign-workspace"
import { CampaignReport } from "@/components/campaigns/campaign-report"
import { parseCampaignSettings } from "@/lib/campaign-settings"

export const metadata: Metadata = { title: "Email campaign" }

export default async function EmailCampaignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")
  const { id } = await params
  const campaign = await getEmailCampaign(organization.id, id)
  if (!campaign) notFound()
  if (campaign.status !== "DRAFT") {
    const query = await searchParams
    const one = (value: string | string[] | undefined) => typeof value === "string" ? value : ""
    const report = await getEmailCampaignReport(organization.id, id, { q: one(query.q).slice(0, 100), activity: one(query.activity), page: Number(one(query.page)) || 1 })
    if (!report) notFound()
    return <CampaignReport {...report} />
  }
  const [senders, sources] = await Promise.all([
    prisma.campaignSender.findMany({ where: { organizationId: organization.id }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, email: true, verifiedAt: true } }),
    prisma.leadSource.findMany({ where: { organizationId: organization.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ])
  const audience = audienceSchema.safeParse(campaign.email?.audience)
  const design = designSchema.safeParse(campaign.email?.design)
  return <EmailCampaignWorkspace
    campaignId={campaign.id} campaignName={campaign.name}
    senders={senders.map((sender) => ({ id: sender.id, name: sender.name, email: sender.email, verified: !!sender.verifiedAt }))}
    sources={sources} initialSenderId={campaign.email?.senderId ?? null}
    initialAudience={audience.success ? audience.data : emptyAudience} audienceSaved={audience.success}
    initialSubject={campaign.email?.subject ?? ""} initialPreviewText={campaign.email?.previewText ?? ""}
    initialDesign={design.success ? design.data : emptyDesign} designSaved={!!campaign.email?.html}
    initialSettings={parseCampaignSettings(campaign.email?.settings)} settingsSaved={!!campaign.email?.settings && JSON.stringify(campaign.email.settings) !== "{}"}
  />
}
