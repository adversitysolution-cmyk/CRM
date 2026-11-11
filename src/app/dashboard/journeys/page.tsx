import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { format } from "date-fns"
import { ArrowRight, Search, Workflow } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { listJourneys, LISTABLE_JOURNEY_STATUSES } from "@/lib/queries/journeys"
import { CreateJourneyDialog } from "@/components/journeys/create-journey-dialog"
import { JourneyCardActions } from "@/components/journeys/journey-card-actions"
import { JourneyStatusBadge } from "@/components/journeys/journey-status-badge"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Journeys" }

function param(value: string | string[] | undefined) { return typeof value === "string" ? value : undefined }

export default async function JourneysPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")
  const params = await searchParams
  const statusParam = param(params.status)
  const filters = {
    q: param(params.q)?.trim().slice(0, 120),
    status: (LISTABLE_JOURNEY_STATUSES as readonly string[]).includes(statusParam ?? "") ? statusParam as "DRAFT" | "ACTIVE" | "PAUSED" : undefined,
    page: Math.min(10_000, Math.max(1, Number(param(params.page)) || 1)),
  }
  const { journeys, total, page, pageSize } = await listJourneys(organization.id, filters)
  const filtered = !!(filters.q || filters.status)
  const pageUrl = (next: number) => { const query = new URLSearchParams(); if (filters.q) query.set("q", filters.q); if (filters.status) query.set("status", filters.status); query.set("page", String(next)); return `/dashboard/journeys?${query}` }
  return <div className="mx-auto max-w-6xl space-y-7 pb-10">
    <div className="flex flex-col gap-5 border-b border-[#DDE5F7] pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500"><Workflow className="size-4" /> Marketing</div><h1 className="text-3xl font-extrabold tracking-tight text-foreground">Journeys</h1><p className="mt-1 text-sm text-neutral-600">Automated multi-step workflows that follow up with your leads.</p></div>
      <CreateJourneyDialog />
    </div>
    <form action="/dashboard/journeys" className="grid gap-3 rounded-2xl border border-[#DDE5F7] bg-white p-3 shadow-2xs sm:grid-cols-[minmax(0,1fr)_160px_auto] sm:items-center">
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" /><Input name="q" defaultValue={filters.q ?? ""} placeholder="Search journeys" aria-label="Search journeys" className="h-10 rounded-xl border-[#DCE3F5] pl-9" /></div>
      <select name="status" defaultValue={filters.status ?? ""} aria-label="Filter by status" className="h-10 rounded-xl border border-[#DCE3F5] bg-white px-3 text-xs text-neutral-700"><option value="">All statuses</option>{LISTABLE_JOURNEY_STATUSES.map((status) => <option key={status} value={status}>{status.charAt(0) + status.slice(1).toLowerCase()}</option>)}</select>
      <Button type="submit" variant="outline" className="h-10 rounded-xl text-xs">Apply</Button>
    </form>
    <div className="flex items-center justify-between"><p className="text-xs font-medium text-neutral-500">{total} journey{total === 1 ? "" : "s"}</p>{filtered && <Link href="/dashboard/journeys" className="text-xs font-semibold text-neutral-700 underline underline-offset-4 hover:text-foreground">Clear filters</Link>}</div>
    {journeys.length ? <div className="space-y-3">{journeys.map((journey) => <div key={journey.id} className="group flex flex-col gap-4 rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs transition-colors hover:border-[#B3C0E6] sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <Link href={`/dashboard/journeys/${journey.id}`} className="min-w-0 flex-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand"><div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#E9EFFF] text-neutral-800"><Workflow className="size-4" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-sm font-bold text-foreground group-hover:underline group-hover:underline-offset-2">{journey.name}</h2><JourneyStatusBadge status={journey.status} />{journey.isPlan && <Link href="/dashboard/plans" className="rounded-md bg-[#ECF1FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-700 hover:underline">Follow-up plan</Link>}</div>{journey.description && <p className="mt-1 line-clamp-1 text-xs text-neutral-500">{journey.description}</p>}<div className="mt-1.5 text-[11px] text-neutral-500">Updated {format(journey.updatedAt, "d MMM yyyy")}</div></div></div></Link>
      <div className="flex items-center justify-between gap-5 pl-13 sm:pl-0"><div className="text-right"><span className="block text-sm font-bold tabular-nums text-foreground">{journey._count.enrollments}</span><span className="text-[11px] text-neutral-500">leads</span></div><Link href={`/dashboard/journeys/${journey.id}`} aria-label={`Open ${journey.name}`} className="flex size-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-[#ECF1FF] hover:text-foreground"><ArrowRight className="size-4" /></Link><JourneyCardActions journey={{ id: journey.id, name: journey.name, description: journey.description, status: journey.status }} /></div>
    </div>)}</div> : <div className="rounded-3xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-14 text-center"><span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[#E9EEFC] text-neutral-800"><Workflow className="size-6" /></span><h2 className="mt-5 text-lg font-bold text-foreground">{filtered ? "No journeys match these filters" : "Your first journey starts here"}</h2><p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">{filtered ? "Try a different search or status." : "Build a workflow that emails your leads, waits for a click, and follows up automatically."}</p><div className="mt-5">{filtered ? <Button asChild variant="outline" className="rounded-xl"><Link href="/dashboard/journeys">Clear filters</Link></Button> : <CreateJourneyDialog label="Create journey" />}</div></div>}
    {total > pageSize && <nav className="flex items-center justify-between pt-2 text-xs text-neutral-600" aria-label="Journey pages"><span>Page {page} of {Math.ceil(total / pageSize)}</span><div className="flex gap-2">{page > 1 && <Button asChild variant="outline" size="sm"><Link href={pageUrl(page - 1)}>Previous</Link></Button>}{page * pageSize < total && <Button asChild variant="outline" size="sm"><Link href={pageUrl(page + 1)}>Next</Link></Button>}</div></nav>}
  </div>
}
