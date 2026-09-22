import Link from "next/link"
import type { Metadata } from "next"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getTelecallerPerformance, getFunnelCounts, getOutcomeBreakdown } from "@/lib/queries/calls"
import { StageBadge } from "@/components/calls/stage-badge"
import { OutcomeBreakdownChart } from "@/components/calls/outcome-breakdown-chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Users, PhoneCall, TrendingUp, Target, ArrowUpRight } from "lucide-react"

export const metadata: Metadata = { title: "Call Performance" }

export default async function CallReportsPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)

  const [performance, funnel, outcomes] = await Promise.all([
    getTelecallerPerformance(organization.id),
    getFunnelCounts(organization.id),
    getOutcomeBreakdown(organization.id),
  ])

  const totalCalls = performance.reduce((sum, p) => sum + p.callsMade, 0)
  const totalConverted = performance.reduce((sum, p) => sum + p.converted, 0)
  const totalAssigned = performance.reduce((sum, p) => sum + p.totalAssigned, 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Call Performance</h1>
        <p className="mt-1 text-xs sm:text-sm text-neutral-600">
          Conversion rate and workload per telecaller, and where leads sit in the pipeline.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Total calls logged</span>
            <PhoneCall className="size-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-neutral-900 tabular-nums">{totalCalls}</div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Leads assigned</span>
            <Users className="size-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-neutral-900 tabular-nums">{totalAssigned}</div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Converted</span>
            <TrendingUp className="size-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-neutral-900 tabular-nums">{totalConverted}</div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Connection rate</span>
            <Target className="size-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-neutral-900 tabular-nums">{outcomes.connectionRate}%</div>
          <p className="mt-0.5 text-[11px] text-neutral-500">Connected ÷ total calls — are they reaching people?</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <h3 className="text-base font-bold text-neutral-900 mb-1">Call outcomes</h3>
          <p className="text-xs text-neutral-500 mb-4">What actually happens when the team dials.</p>
          <OutcomeBreakdownChart data={outcomes.breakdown} />
        </div>

        <div className="lg:col-span-3 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <h3 className="text-base font-bold text-neutral-900 mb-4">Pipeline funnel</h3>
          <div className="flex flex-wrap gap-3">
            {funnel.map((f) => (
              <div key={f.stage} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-4 py-3 min-w-32">
                <StageBadge stage={f.stage} />
                <div className="mt-1.5 text-xl font-extrabold text-neutral-900 tabular-nums">{f.count}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs overflow-hidden">
        <div className="p-6 pb-0">
          <h3 className="text-base font-bold text-neutral-900">Telecaller performance</h3>
          <p className="text-xs text-neutral-500 mt-0.5">Click a telecaller for their full drill-down report.</p>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="border-b border-[#ECE9E2] bg-[#FAF8F5] hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-neutral-700">Telecaller</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-700">Assigned</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-700">Open</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-700">Calls made</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-700">Converted</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-700">Conversion rate</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Status</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {performance.map((p) => (
              <TableRow key={p.userId} className="border-b border-[#F0EDE6] hover:bg-[#FAF8F5]">
                <TableCell>
                  <Link href={`/dashboard/calls/reports/${p.userId}`} className="hover:underline underline-offset-2">
                    <span className="text-xs font-semibold text-neutral-900">{p.name}</span>
                    <span className="block text-[11px] text-neutral-500 font-mono">{p.email}</span>
                  </Link>
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-900">{p.totalAssigned}</TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-900">{p.openLeads}</TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-900">{p.callsMade}</TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-emerald-700">{p.converted}</TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-900">{p.conversionRate}%</TableCell>
                <TableCell>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                      p.active ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-neutral-300 bg-neutral-100 text-neutral-500"
                    }`}
                  >
                    {p.active ? "Active" : "Disabled"}
                  </span>
                </TableCell>
                <TableCell>
                  <Link href={`/dashboard/calls/reports/${p.userId}`}>
                    <ArrowUpRight className="size-3.5 text-neutral-400 hover:text-neutral-800" />
                  </Link>
                </TableCell>
              </TableRow>
            ))}
            {performance.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="text-center text-xs text-neutral-500 py-8">
                  No telecallers yet. Add one from Settings → Telecallers.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
