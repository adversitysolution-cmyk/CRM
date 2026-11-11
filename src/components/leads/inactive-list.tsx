"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, RotateCcw } from "lucide-react"
import { reactivateLeads } from "@/actions/inactive-leads"
import { Button } from "@/components/ui/button"

export type InactiveRow = { id: string; name: string; contact: string; source: string; owner: string | null; quietFor: string; barrier: string | null }

export function InactiveList({ rows, plans }: { rows: InactiveRow[]; plans: { id: string; name: string; kind: string }[] }) {
  const router = useRouter()
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [planId, setPlanId] = React.useState("")
  const [pending, startTransition] = React.useTransition()
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const allOnPage = rows.length > 0 && rows.every((row) => selected.has(row.id))

  function run(ids: string[]) {
    startTransition(async () => {
      const result = await reactivateLeads(ids, planId || null)
      if (!result.ok || !result.data) return void toast.error(result.ok ? "Nothing changed" : (result.message ?? "Could not reactivate"))
      const { reactivated, planStarted, planSkipped } = result.data
      toast.success(`${reactivated} lead${reactivated === 1 ? "" : "s"} reactivated${planId ? `, ${planStarted} started on the plan${planSkipped ? ` (${planSkipped} could not join it)` : ""}` : ""}`)
      setSelected(new Set())
      router.refresh()
    })
  }

  if (rows.length === 0) return <p className="rounded-2xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] p-8 text-center text-sm text-neutral-600">No inactive leads. A lead appears here after it has gone without any contact for the number of days set in Settings.</p>
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#DCE3F5] bg-white p-3 shadow-2xs">
        <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700"><input type="checkbox" checked={allOnPage} onChange={() => setSelected(allOnPage ? new Set() : new Set(rows.map((row) => row.id)))} className="size-4 accent-[#1212C8]" /> Select all on this page</label>
        <select aria-label="Plan for reactivated leads" value={planId} onChange={(event) => setPlanId(event.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs sm:max-w-xs">
          <option value="">Reactivate without starting a plan</option>
          {plans.map((plan) => <option key={plan.id} value={plan.id}>Start “{plan.name}” ({plan.kind})</option>)}
        </select>
        <Button type="button" disabled={pending || selected.size === 0} onClick={() => run([...selected])} className="h-9 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-3.5" />} Reactivate {selected.size || ""}</Button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
        <ul className="divide-y divide-[#EEF2FC]">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center gap-3 px-4 py-3">
              <input type="checkbox" aria-label={`Select ${row.name}`} checked={selected.has(row.id)} onChange={() => toggle(row.id)} className="size-4 accent-[#1212C8]" />
              <div className="min-w-0 flex-1">
                <Link href={`/dashboard/calls/${row.id}`} className="block truncate text-sm font-semibold text-foreground hover:underline">{row.name}</Link>
                <p className="truncate text-[11px] text-neutral-500">{row.contact || "No contact details"} · {row.source} · {row.owner ?? "No owner"}{row.barrier ? ` · ${row.barrier}` : ""}</p>
              </div>
              <span className="shrink-0 text-[11px] font-semibold text-neutral-500">quiet {row.quietFor}</span>
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run([row.id])} className="h-8 shrink-0 rounded-lg text-xs font-semibold">Reactivate</Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
