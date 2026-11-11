import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Megaphone, Plus } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatLimit, hasFeature, limitOf } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { formatInZone } from "@/lib/timezone"
import { monthlyUsage } from "@/lib/whatsapp/campaign-service"
import { CAMPAIGN_STATUS_LABEL, type CampaignView } from "@/lib/whatsapp/campaign-rules"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "WhatsApp campaigns" }
export const dynamic = "force-dynamic"

export default async function WhatsAppCampaignsPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const entitlements = entitlementsOf(organization)
  const included = hasFeature(entitlements, "WA_CAMPAIGNS")
  const [account, campaigns, usage] = await Promise.all([
    prisma.whatsAppAccount.findFirst({ where: { organizationId: organization.id }, orderBy: { connectedAt: "asc" }, select: { id: true } }),
    prisma.whatsAppCampaign.findMany({ where: { organizationId: organization.id }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, name: true, status: true, totalRecipients: true, skippedCount: true, estimatedCost: true, scheduledAt: true, createdAt: true, templateSnapshot: true } }),
    monthlyUsage(organization),
  ])
  const sentByCampaign = campaigns.length
    ? await prisma.whatsAppCampaignRecipient.groupBy({ by: ["campaignId"], where: { campaignId: { in: campaigns.map((campaign) => campaign.id) }, status: "SENT" }, _count: { _all: true } })
    : []
  const sent = new Map(sentByCampaign.map((row) => [row.campaignId, row._count._all]))
  const campaignLimit = limitOf(entitlements, "waCampaignsPerMonth")
  const marketingLimit = limitOf(entitlements, "waMarketingPerMonth")

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">WhatsApp campaigns</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">Send an approved template to a group of leads. People who have not agreed to marketing, or cannot be reached on WhatsApp, are left out automatically.</p>
        </div>
        {included && account && <Button asChild className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"><Link href="/dashboard/whatsapp/campaigns/new"><Plus className="mr-1.5 size-4" /> New campaign</Link></Button>}
      </div>

      {!included && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">WhatsApp campaigns are not part of your plan ({entitlements.planName}). Ask LeadHub to add them.</p>}
      {included && !account && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Connect a WhatsApp number first. See WhatsApp, then Settings.</p>}

      {included && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4"><p className="text-xl font-extrabold">{usage.campaigns} of {formatLimit(campaignLimit)}</p><p className="text-xs text-neutral-600">campaigns started this month</p></div>
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4"><p className="text-xl font-extrabold">{usage.marketing.toLocaleString("en-IN")} of {formatLimit(marketingLimit)}</p><p className="text-xs text-neutral-600">marketing messages sent this month</p></div>
        </div>
      )}

      {included && account && (campaigns.length === 0 ? (
        <EmptyState icon={Megaphone} title="No campaigns yet" description="Create an approved template first, then send it to a group of leads." action={<Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700"><Link href="/dashboard/whatsapp/campaigns/new">New campaign</Link></Button>} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-2.5">Campaign</th><th className="px-4 py-2.5">Template</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Sent</th><th className="px-4 py-2.5">Left out</th><th className="px-4 py-2.5">Estimated cost</th><th className="px-4 py-2.5">Started</th></tr></thead>
            <tbody className="divide-y divide-[#EEF2FB]">
              {campaigns.map((campaign) => {
                const status = CAMPAIGN_STATUS_LABEL[campaign.status as CampaignView]
                const snapshot = campaign.templateSnapshot as unknown as { name: string }
                return (
                  <tr key={campaign.id} className="hover:bg-[#F8FAFF]">
                    <td className="px-4 py-3"><Link href={`/dashboard/whatsapp/campaigns/${campaign.id}`} className="font-semibold text-foreground hover:underline">{campaign.name}</Link></td>
                    <td className="px-4 py-3 font-mono text-[11px] text-neutral-600">{snapshot.name}</td>
                    <td className="px-4 py-3"><span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${status.style}`}>{status.label}</span></td>
                    <td className="px-4 py-3">{(sent.get(campaign.id) ?? 0).toLocaleString("en-IN")} of {campaign.totalRecipients.toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 text-neutral-600">{campaign.skippedCount.toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3">{campaign.estimatedCost === null ? "—" : `₹${Number(campaign.estimatedCost).toLocaleString("en-IN")}`}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{formatInZone(campaign.scheduledAt && campaign.status === "SCHEDULED" ? campaign.scheduledAt : campaign.createdAt, organization.timezone).split(",").slice(0, 2).join(",")}{campaign.status === "SCHEDULED" ? " (scheduled)" : ""}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}
