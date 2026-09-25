import Link from "next/link"
import type { Metadata } from "next"
import { CheckCircle2, Radio, Users, TrendingUp, CalendarDays, Plus, ArrowRight, PhoneCall } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getOverviewStats, getLeadsPerDay, getLeadsBySource, getRecentLeads } from "@/lib/queries/stats"
import { StatCard } from "@/components/stat-card"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { LeadsChart } from "@/components/leads-chart"
import { formatInZone } from "@/lib/timezone"

export const metadata: Metadata = { title: "Overview — LeadHub CRM" }

export default async function DashboardOverviewPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role === "TELECALLER" || membership.role === "MEMBER") {
    const since = new Date(); since.setHours(0, 0, 0, 0)
    const [open, due, movesToday, callsToday, recent] = await Promise.all([
      prisma.lead.count({ where: { organizationId: organization.id, assignedToId: membership.userId, pipelineStage: { isWonStage: false, isLostStage: false } } }),
      prisma.lead.count({ where: { organizationId: organization.id, assignedToId: membership.userId, nextFollowUpAt: { lte: new Date() }, pipelineStage: { isWonStage: false, isLostStage: false } } }),
      prisma.leadStageChange.count({ where: { organizationId: organization.id, changedById: membership.userId, createdAt: { gte: since } } }),
      prisma.callLog.count({ where: { organizationId: organization.id, calledById: membership.userId, createdAt: { gte: since } } }),
      prisma.leadStageChange.findMany({ where: { organizationId: organization.id, changedById: membership.userId }, include: { lead: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    ])
    return <div className="space-y-6">
      <div><h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">My Dashboard</h1><p className="mt-1 text-sm text-neutral-600">Your current workload and completed handoffs.</p></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Open leads" value={open} icon={Users} /><StatCard label="Due follow-ups" value={due} icon={CalendarDays} /><StatCard label="Stage moves today" value={movesToday} icon={CheckCircle2} /><StatCard label="Calls today" value={callsToday} icon={PhoneCall} />
      </div>
      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-neutral-900">Recent activity</h2><p className="text-xs text-neutral-500">Completed work remains here after ownership moves to the next person.</p></div><Button asChild variant="outline" size="sm"><Link href="/dashboard/calls">Open my leads</Link></Button></div>
        <div className="space-y-2">{recent.map((item) => <div key={item.id} className="flex items-center justify-between rounded-xl border border-[#ECE9E2] px-3 py-2 text-xs"><span><strong>{item.lead.name ?? "Unnamed lead"}</strong> moved to {item.toStageName}{item.toAssigneeName ? ` · handed to ${item.toAssigneeName}` : ""}</span><span className="text-neutral-400">{formatInZone(item.createdAt, organization.timezone)}</span></div>)}{recent.length === 0 && <p className="py-6 text-center text-xs text-neutral-500">No completed stage moves yet.</p>}</div>
      </div>
    </div>
  }

  const sources = await getLeadsBySource(organization.id)
  const hasSource = sources.length > 0

  if (!hasSource) {
    return <OnboardingChecklist hasSource={false} hasLead={false} />
  }

  const [stats, chartData, recentLeads] = await Promise.all([
    getOverviewStats(organization.id, organization.timezone),
    getLeadsPerDay(organization.id, organization.timezone),
    getRecentLeads(organization.id),
  ])

  if (stats.total === 0) {
    return <OnboardingChecklist hasSource={true} hasLead={false} />
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">Workspace Overview</h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Real-time lead ingestion metrics for {organization.name}.
          </p>
        </div>
        <Button asChild className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 shadow-sm text-xs font-semibold h-10 px-4">
          <Link href="/dashboard/sources/new">
            <Plus className="size-3.5 mr-1.5" />
            Add Lead Source
          </Link>
        </Button>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total leads" value={stats.total} icon={Users} />
        <StatCard label="Today" value={stats.today} icon={CalendarDays} />
        <StatCard label="Last 7 days" value={stats.last7} icon={TrendingUp} />
        <StatCard label="Last 30 days" value={stats.last30} icon={TrendingUp} />
      </div>

      {/* Chart & Sources Breakdown */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <div className="mb-4">
            <h3 className="text-base font-bold text-neutral-900">Leads Per Day</h3>
            <p className="text-xs text-neutral-500">Trailing 14-day ingestion volume</p>
          </div>
          <LeadsChart data={chartData} />
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <div className="mb-4">
            <h3 className="text-base font-bold text-neutral-900">Leads by Channel</h3>
            <p className="text-xs text-neutral-500">Distribution across connected sources</p>
          </div>
          <div className="overflow-hidden rounded-xl border border-[#ECE9E2]">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#FAF8F5] hover:bg-[#FAF8F5]">
                  <TableHead className="text-xs font-semibold text-neutral-700">Source</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-700">Type</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-neutral-700">Leads</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sources.map((s) => (
                  <TableRow key={s.id} className="hover:bg-[#FAF8F5]">
                    <TableCell className="font-semibold text-neutral-900 text-xs">{s.name}</TableCell>
                    <TableCell>
                      <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EA] px-2 py-0.5 text-[10px] font-medium text-neutral-800">
                        {s.type.replace(/_/g, " ")}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-900">{s.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* Recent Leads Table Card */}
      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-neutral-900">Recent Ingested Leads</h3>
            <p className="text-xs text-neutral-500">Latest submissions captured in real time</p>
          </div>
          <Button asChild variant="outline" size="sm" className="rounded-xl border-[#D8D5CD] text-xs font-medium hover:bg-[#FAF8F5]">
            <Link href="/dashboard/leads">
              <span>View all leads</span>
              <ArrowRight className="ml-1 size-3.5" />
            </Link>
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#ECE9E2]">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#FAF8F5] hover:bg-[#FAF8F5]">
                <TableHead className="text-xs font-semibold text-neutral-700">Received At</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Name</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Email</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Channel</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentLeads.map((lead) => (
                <TableRow key={lead.id} className="hover:bg-[#FAF8F5] text-xs">
                  <TableCell className="text-neutral-500 font-mono text-[11px]">
                    {formatInZone(lead.receivedAt, organization.timezone)}
                  </TableCell>
                  <TableCell className="font-semibold text-neutral-900">{lead.name ?? "—"}</TableCell>
                  <TableCell className="text-neutral-600 font-mono text-[11px]">{lead.email ?? "—"}</TableCell>
                  <TableCell>
                    <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EA] px-2 py-0.5 text-[10px] font-medium text-neutral-800">
                      {lead.sourceName}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}

function OnboardingChecklist({ hasSource, hasLead }: { hasSource: boolean; hasLead: boolean }) {
  const steps = [
    { label: "Company workspace created", done: true },
    { label: "Connect your first lead source (Meta, Google, Webhook)", done: hasSource },
    { label: "Receive and verify your first incoming lead", done: hasLead },
  ]

  return (
    <div className="mx-auto max-w-xl py-8">
      <div className="text-center mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">Welcome to LeadHub</h1>
        <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
          Complete these quick steps to activate your real-time lead inbox.
        </p>
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-8 shadow-[0_16px_50px_rgba(0,0,0,0.05)] space-y-6">
        <div className="space-y-3.5">
          {steps.map((step, idx) => (
            <div
              key={step.label}
              className={`flex items-center gap-3.5 rounded-xl border p-3.5 transition-colors ${
                step.done
                  ? "border-[#ECE9E2] bg-[#FAF8F5]"
                  : idx === 1 && !hasSource
                  ? "border-neutral-900 bg-white shadow-2xs ring-1 ring-neutral-900"
                  : "border-[#ECE9E2] bg-white"
              }`}
            >
              {step.done ? (
                <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                  <CheckCircle2 className="size-4 text-emerald-700" />
                </div>
              ) : (
                <div className="flex size-6 shrink-0 items-center justify-center rounded-full border border-neutral-300 text-xs font-bold text-neutral-600">
                  {idx + 1}
                </div>
              )}
              <span className={`text-xs sm:text-sm font-medium ${step.done ? "text-neutral-500 line-through" : "text-neutral-900"}`}>
                {step.label}
              </span>
            </div>
          ))}
        </div>

        {!hasSource && (
          <Button asChild className="w-full h-11 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 shadow-sm text-xs font-semibold cursor-pointer">
            <Link href="/dashboard/sources/new" className="flex items-center justify-center gap-2">
              <Radio className="size-4" />
              <span>Connect your first lead source</span>
              <ArrowRight className="size-4 ml-1" />
            </Link>
          </Button>
        )}

        {hasSource && !hasLead && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 text-center">
            <p className="text-xs font-medium text-amber-900">
              Source connected! Waiting for your first submission to arrive…
            </p>
            <p className="text-[11px] text-amber-700 mt-1">
              You can test the source directly by clicking &ldquo;Send test lead&rdquo; in the Sources tab.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
