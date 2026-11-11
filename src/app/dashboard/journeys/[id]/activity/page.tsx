import Link from "next/link"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getJourney } from "@/lib/queries/journeys"
import { getJourneyStats, listJourneyEnrollments } from "@/lib/queries/journey-stats"
import { EXIT_REASON_LABEL } from "@/lib/journeys/stats-types"
import { JourneyHeader } from "@/components/journeys/journey-header"
import { ActivityTable } from "@/components/journeys/activity-table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const metadata: Metadata = { title: "Journey activity" }

function param(value: string | string[] | undefined) { return typeof value === "string" ? value : undefined }
const STATUSES = ["ACTIVE", "WAITING", "ON_HOLD", "COMPLETED", "EXITED", "FAILED"]
const statusLabel = (status: string) => status.charAt(0) + status.slice(1).toLowerCase().replace("_", " ")

export default async function JourneyActivityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")
  const { id } = await params
  const query = await searchParams
  const journey = await getJourney(organization.id, id)
  if (!journey) notFound()
  const filters = { status: param(query.status), q: param(query.q)?.trim().slice(0, 100), page: Number(param(query.page)) || 1 }
  const [stats, list] = await Promise.all([getJourneyStats(organization.id, journey.id), listJourneyEnrollments(organization.id, journey.id, filters)])
  const t = stats.totals
  const inProgress = (t.ACTIVE ?? 0) + (t.WAITING ?? 0)
  const cards: [string, number, string?][] = [
    ["Leads in journey", t.all], ["In progress", inProgress], ["On hold", t.ON_HOLD ?? 0, (t.ON_HOLD ?? 0) > 0 ? "text-amber-700" : undefined], ["Completed", t.COMPLETED ?? 0], ["Left early", t.EXITED ?? 0], ["Failed", t.FAILED ?? 0, (t.FAILED ?? 0) > 0 ? "text-red-700" : undefined],
    ["Emails sent", stats.emails.sent], ["Clicked", stats.emails.clicked], ["Needs follow-up", stats.followUps], ["Unsubscribed", stats.emails.unsubscribed],
    ...(stats.whatsapp.sent + stats.whatsapp.failed > 0 ? ([["WhatsApp sent", stats.whatsapp.sent], ["WhatsApp delivered", stats.whatsapp.delivered], ["WhatsApp read", stats.whatsapp.read], ["WhatsApp failed", stats.whatsapp.failed, stats.whatsapp.failed > 0 ? "text-red-700" : undefined]] as [string, number, string?][]) : []),
  ]
  const pageUrl = (next: number) => { const q = new URLSearchParams(); if (filters.status) q.set("status", filters.status); if (filters.q) q.set("q", filters.q); q.set("page", String(next)); return `/dashboard/journeys/${journey.id}/activity?${q}` }
  const exits = Object.entries(stats.exitReasons)
  return <div className="mx-auto max-w-6xl space-y-6 pb-10">
    <JourneyHeader journey={journey} active="activity" />
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{cards.map(([label, value, tone]) => <div key={label} className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs"><span className={`block text-2xl font-bold tabular-nums ${tone ?? "text-foreground"}`}>{value.toLocaleString()}</span><span className="text-[11px] text-neutral-500">{label}</span></div>)}</div>
    <p className="text-[11px] leading-relaxed text-neutral-500">“Clicked” counts real clicks only: on the main link you chose, and not within seconds of sending, so mail scanners are ignored. Opens are unreliable and are not shown here.</p>
    {exits.length > 0 && <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4"><h2 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Why leads left early</h2><div className="mt-2 flex flex-wrap gap-2">{exits.map(([reason, count]) => <span key={reason} className="rounded-full bg-[#ECF1FF] px-3 py-1 text-xs text-neutral-700">{EXIT_REASON_LABEL[reason] ?? reason.replaceAll("_", " ")} · <strong>{count}</strong></span>)}</div></div>}
    <form action={`/dashboard/journeys/${journey.id}/activity`} className="grid gap-3 rounded-2xl border border-[#DDE5F7] bg-white p-3 shadow-2xs sm:grid-cols-[minmax(0,1fr)_170px_auto] sm:items-center">
      <Input name="q" defaultValue={filters.q ?? ""} placeholder="Search by name or email" aria-label="Search leads" className="h-10 rounded-xl border-[#DCE3F5]" />
      <select name="status" defaultValue={filters.status ?? ""} aria-label="Filter by status" className="h-10 rounded-xl border border-[#DCE3F5] bg-white px-3 text-xs text-neutral-700"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
      <Button type="submit" variant="outline" className="h-10 rounded-xl text-xs">Apply</Button>
    </form>
    <ActivityTable rows={list.rows.map((row) => ({ ...row, enrolledAt: row.enrolledAt.toISOString(), nextRunAt: row.nextRunAt?.toISOString() ?? null, completedAt: row.completedAt?.toISOString() ?? null }))} total={list.total} />
    {list.total > list.pageSize && <nav className="flex items-center justify-between pt-2 text-xs text-neutral-600" aria-label="Lead pages"><span>Page {list.page} of {Math.ceil(list.total / list.pageSize)}</span><div className="flex gap-2">{list.page > 1 && <Button asChild variant="outline" size="sm"><Link href={pageUrl(list.page - 1)}>Previous</Link></Button>}{list.page * list.pageSize < list.total && <Button asChild variant="outline" size="sm"><Link href={pageUrl(list.page + 1)}>Next</Link></Button>}</div></nav>}
  </div>
}
