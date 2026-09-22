import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { ChevronLeft, Users, PhoneCall, TrendingUp, Target } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getCampaignDashboard } from "@/lib/queries/campaigns"
import { listSourcesForOrg } from "@/lib/queries/sources"
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge"
import { CampaignStatusSelect } from "@/components/campaigns/campaign-status-select"
import { BulkAddLeadsForm } from "@/components/campaigns/bulk-add-leads-form"
import { StageBadge } from "@/components/calls/stage-badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { format } from "date-fns"

export const metadata: Metadata = { title: "Campaign" }

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")
  const { id } = await params

  const [dashboard, sources] = await Promise.all([
    getCampaignDashboard(organization.id, id),
    listSourcesForOrg(organization.id),
  ])
  if (!dashboard) notFound()

  const { campaign, total, called, pending, converted, conversionRate, stageFunnel, telecallerBreakdown, leads } = dashboard

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/campaigns"
        className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 transition-colors"
      >
        <ChevronLeft className="size-3.5" />
        Back to campaigns
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">{campaign.name}</h1>
            <CampaignStatusBadge status={campaign.status} />
          </div>
          {campaign.description && <p className="mt-1 text-xs sm:text-sm text-neutral-600 max-w-xl">{campaign.description}</p>}
          {(campaign.startDate || campaign.endDate) && (
            <p className="mt-1 text-[11px] text-neutral-400">
              {campaign.startDate ? format(campaign.startDate, "MMM d, yyyy") : "—"} –{" "}
              {campaign.endDate ? format(campaign.endDate, "MMM d, yyyy") : "—"}
            </p>
          )}
        </div>
        <CampaignStatusSelect campaignId={campaign.id} status={campaign.status} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Total leads</span>
            <Users className="size-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-neutral-900 tabular-nums">{total}</div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Called</span>
            <PhoneCall className="size-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-neutral-900 tabular-nums">{called}</div>
          <p className="mt-0.5 text-[11px] text-neutral-500">{pending} pending</p>
        </div>
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Converted</span>
            <TrendingUp className="size-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums">{converted}</div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Conversion rate</span>
            <Target className="size-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-neutral-900 tabular-nums">{conversionRate}%</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <h3 className="text-base font-bold text-neutral-900 mb-1">Add leads to this campaign</h3>
          <p className="text-xs text-neutral-500 mb-4">Manually tag existing leads in — filter, then confirm.</p>
          <BulkAddLeadsForm campaignId={campaign.id} sources={sources.map((s) => ({ id: s.id, name: s.name }))} />
        </div>

        <div className="lg:col-span-3 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <h3 className="text-base font-bold text-neutral-900 mb-4">Pipeline funnel</h3>
          <div className="flex flex-wrap gap-3">
            {stageFunnel.map((f) => (
              <div key={f.stage} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-4 py-3 min-w-32">
                <StageBadge stage={f.stage} />
                <div className="mt-1.5 text-xl font-extrabold text-neutral-900 tabular-nums">{f.count}</div>
              </div>
            ))}
          </div>

          {telecallerBreakdown.length > 0 && (
            <>
              <h3 className="text-base font-bold text-neutral-900 mb-3 mt-6">Telecaller breakdown</h3>
              <div className="space-y-2">
                {telecallerBreakdown.map((t) => (
                  <div
                    key={t.userId}
                    className="flex items-center justify-between rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-4 py-2.5"
                  >
                    <span className="text-xs font-semibold text-neutral-900">{t.name}</span>
                    <span className="text-xs font-bold text-neutral-900 tabular-nums">{t.count} leads</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs overflow-hidden">
        <div className="p-6 pb-0">
          <h3 className="text-base font-bold text-neutral-900">Leads in this campaign</h3>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="border-b border-[#ECE9E2] bg-[#FAF8F5] hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-neutral-700">Lead</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Source</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Stage</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Assigned to</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Received</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.map((lead) => (
              <TableRow key={lead.id} className="border-b border-[#F0EDE6] hover:bg-[#FAF8F5]">
                <TableCell>
                  <Link href={`/dashboard/calls/${lead.id}`} className="hover:underline underline-offset-2">
                    <span className="text-xs font-semibold text-neutral-900">{lead.name ?? "Unnamed lead"}</span>
                    <span className="block text-[11px] text-neutral-500 font-mono">{lead.email ?? lead.phone ?? "—"}</span>
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-medium text-neutral-700">
                    {lead.sourceName}
                  </span>
                </TableCell>
                <TableCell>
                  <StageBadge stage={lead.stage} />
                </TableCell>
                <TableCell className="text-xs text-neutral-700">
                  {lead.assignedTo?.name ?? <span className="text-neutral-400">Unassigned</span>}
                </TableCell>
                <TableCell className="text-[11px] font-mono text-neutral-500">
                  {format(lead.receivedAt, "MMM d, yyyy")}
                </TableCell>
              </TableRow>
            ))}
            {leads.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="text-center text-xs text-neutral-500 py-8">
                  No leads in this campaign yet — use the filter tool above to add some.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
