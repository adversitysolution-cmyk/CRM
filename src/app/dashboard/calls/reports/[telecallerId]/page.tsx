import Link from "next/link"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { ChevronLeft, PhoneCall, Target, Clock, AlertCircle, Users } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getTelecallerById, getTelecallerDrillDown } from "@/lib/queries/calls"
import { StatCard } from "@/components/stat-card"
import { StageBadge } from "@/components/calls/stage-badge"
import { CallsPerDayChart } from "@/components/calls/calls-per-day-chart"
import { OutcomeBreakdownChart } from "@/components/calls/outcome-breakdown-chart"
import { OUTCOME_LABEL } from "@/lib/lead-stage"
import { formatDistanceToNow } from "date-fns"

export const metadata: Metadata = { title: "Telecaller Report" }

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "No calls yet"
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`
  if (seconds < 86400) return `${Math.round(seconds / 3600)} hr`
  return `${Math.round(seconds / 86400)} days`
}

export default async function TelecallerDrillDownPage({
  params,
}: {
  params: Promise<{ telecallerId: string }>
}) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  const { telecallerId } = await params

  const telecaller = await getTelecallerById(organization.id, telecallerId)
  if (!telecaller) notFound()

  const report = await getTelecallerDrillDown(organization.id, telecallerId)

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/calls/reports"
        className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 transition-colors"
      >
        <ChevronLeft className="size-3.5" />
        Back to reports
      </Link>

      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">{telecaller.user.name}</h1>
          <p className="mt-1 text-xs sm:text-sm text-neutral-600 font-mono">{telecaller.user.email}</p>
        </div>
        <span
          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
            telecaller.user.active
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-neutral-300 bg-neutral-100 text-neutral-500"
          }`}
        >
          {telecaller.user.active ? "Active" : "Disabled"}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Calls (last 500)" value={report.totalCalls} icon={PhoneCall} />
        <StatCard label="Connection rate" value={`${report.connectionRate}%`} icon={Target} />
        <StatCard label="Leads assigned" value={report.totalAssigned} icon={Users} />
        <StatCard label="Overdue follow-ups" value={report.overdueCount} icon={AlertCircle} />
        <StatCard label="Avg. response time" value={formatDuration(report.avgResponseSeconds)} icon={Clock} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <h3 className="text-base font-bold text-neutral-900 mb-1">Calls per day</h3>
          <p className="text-xs text-neutral-500 mb-4">Trailing 30 days</p>
          <CallsPerDayChart data={report.callsPerDay} />
        </div>
        <div className="lg:col-span-2 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <h3 className="text-base font-bold text-neutral-900 mb-1">Call outcomes</h3>
          <p className="text-xs text-neutral-500 mb-4">Last 500 calls</p>
          <OutcomeBreakdownChart data={report.outcomeBreakdown} />
        </div>
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
        <h3 className="text-base font-bold text-neutral-900 mb-4">Stage progression</h3>
        <p className="text-xs text-neutral-500 mb-4">Where their assigned leads currently sit — NEW → FOLLOW_UP → CONVERTED.</p>
        <div className="flex flex-wrap gap-3">
          {report.stageProgression.map((s) => (
            <div key={s.stage} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-4 py-3 min-w-32">
              <StageBadge stage={s.stage} />
              <div className="mt-1.5 text-xl font-extrabold text-neutral-900 tabular-nums">{s.count}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
        <h3 className="text-base font-bold text-neutral-900 mb-1">Recent call notes</h3>
        <p className="text-xs text-neutral-500 mb-4">
          For quality monitoring — what they&apos;re actually writing after calls.
        </p>
        {report.recentNotes.length === 0 ? (
          <p className="text-xs text-neutral-500">No notes logged yet.</p>
        ) : (
          <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
            {report.recentNotes.map((n, i) => (
              <div key={i} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
                <div className="flex items-center justify-between">
                  <Link
                    href={`/dashboard/calls/${n.leadId}`}
                    className="text-xs font-bold text-neutral-900 hover:underline underline-offset-2"
                  >
                    {n.leadName ?? "Unnamed lead"}
                  </Link>
                  <span className="text-[11px] text-neutral-500 font-mono">
                    {formatDistanceToNow(n.createdAt, { addSuffix: true })}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] font-medium text-neutral-500">
                  {OUTCOME_LABEL[n.outcome] ?? n.outcome}
                </p>
                <p className="mt-1.5 text-xs text-neutral-700 leading-relaxed">{n.note}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
