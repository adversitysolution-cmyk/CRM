"use client"

import * as React from "react"
import { LeadQueueTable, type QueueLeadRow } from "@/components/calls/lead-queue-table"

export type QueueStageTab = { id: string; label: string }
export type QueueRow = QueueLeadRow & { stageId: string | null }

/** Stage tabs for a worker's queue. All leads are already here, so switching tabs happens in the browser. */
export function QueueView({ stages, rows, initialStage }: { stages: QueueStageTab[]; rows: QueueRow[]; initialStage: string }) {
  const [active, setActive] = React.useState(initialStage)
  const visible = active === "all" ? rows : rows.filter((row) => row.stageId === active)

  function choose(next: string) {
    setActive(next)
    window.history.replaceState(null, "", `/dashboard/calls?stage=${next}`)
  }

  const tab = (id: string, label: string, count: number) => (
    <button
      key={id}
      type="button"
      onClick={() => choose(id)}
      aria-current={active === id ? "page" : undefined}
      className={`relative flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold transition-colors ${active === id ? "text-foreground" : "text-neutral-500 hover:text-neutral-700"}`}
    >
      {label}
      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active === id ? "bg-brand text-white" : "bg-[#E9EEFC] text-neutral-500"}`}>{count}</span>
      {active === id && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand" />}
    </button>
  )

  return (
    <>
      <div className="flex flex-wrap items-center gap-1 border-b border-[#E5EBFA]">
        {stages.map((stage) => tab(stage.id, stage.label, rows.filter((row) => row.stageId === stage.id).length))}
        {tab("all", "All", rows.length)}
      </div>
      <LeadQueueTable leads={visible} emptyText="No leads are assigned to you in this stage." />
    </>
  )
}
