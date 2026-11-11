"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, Hourglass, X } from "lucide-react"
import { hideWaitingNoticeToday } from "@/actions/lead-routing"
import type { WaitingSource } from "@/lib/queries/waiting-leads"

function age(date: Date) {
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000)
  if (days <= 0) return "today"
  return days === 1 ? "1 day ago" : `${days} days ago`
}

/** Leads that arrived but have not been added to a pipeline yet. They stay put until someone decides where they belong. */
export function WaitingLeadsCard({ total, sources, hidden = false }: { total: number; sources: WaitingSource[]; hidden?: boolean }) {
  const [dismissed, setDismissed] = React.useState(false)
  if (total === 0 || hidden || dismissed) return null
  const shown = sources.slice(0, 5)
  return (
    <section aria-label="Leads waiting for a pipeline" className="rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand ring-1 ring-[#DCE3F5]"><Hourglass className="size-5" /></span>
          <div>
            <h2 className="text-sm font-bold text-foreground">{total} {total === 1 ? "lead is" : "leads are"} waiting for a pipeline</h2>
            <p className="mt-0.5 text-xs text-neutral-600">They arrived but nobody has added them to a pipeline yet, so they are not being worked.</p>
          </div>
        </div>
        <div className="flex items-center gap-2"><button type="button" onClick={() => { setDismissed(true); void hideWaitingNoticeToday() }} title="Hide until tomorrow. It returns each morning until no lead is waiting." className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-neutral-600 transition-colors hover:bg-white hover:text-foreground"><X className="size-3.5" />Hide for today</button><Link href="/dashboard/leads?pipeline=none" className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700">Review waiting leads<ArrowRight className="size-3.5" /></Link></div>
      </div>
      <ul className="mt-4 divide-y divide-[#E5EBFA] rounded-xl bg-white ring-1 ring-[#DCE3F5]">
        {shown.map((source) => (
          <li key={`${source.sourceId}-${source.sourceName}`}>
            <Link href={`/dashboard/leads?pipeline=none${source.sourceId ? `&source=${source.sourceId}` : ""}`} className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-[#F5F8FF] focus-visible:outline-2 focus-visible:outline-brand">
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">{source.sourceName}</span>
              <span className="shrink-0 text-xs text-neutral-500">oldest {age(source.oldest)}</span>
              <span className="shrink-0 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold tabular-nums text-brand-700">{source.count}</span>
            </Link>
          </li>
        ))}
        {sources.length > shown.length && <li className="px-4 py-2 text-xs text-neutral-500">and {sources.length - shown.length} more {sources.length - shown.length === 1 ? "source" : "sources"}</li>}
      </ul>
    </section>
  )
}
