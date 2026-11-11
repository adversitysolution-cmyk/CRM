"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowDown, ArrowUp, Loader2, Settings2 } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { movePlan, savePlanRules } from "@/actions/follow-up-plans"
import { ConditionEditor } from "@/components/journeys/builder/condition-editor"
import { LookupsProvider, emptyLookups } from "@/components/journeys/builder/lookups"
import type { PlanListItem, PlanLookups } from "@/lib/queries/follow-up-plans"
import { JourneyStatusBadge } from "@/components/journeys/journey-status-badge"

export function PlanCard({ plan, position, total, lookups }: { plan: PlanListItem; position: number; total: number; lookups: PlanLookups }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [open, setOpen] = React.useState(false)
  const [rules, setRules] = React.useState<Record<string, unknown>>(plan.match && typeof plan.match === "object" ? (plan.match as Record<string, unknown>) : { match: "all", rules: [] })
  const o = plan.outcomes
  const move = (direction: "up" | "down") => startTransition(async () => { const result = await movePlan(plan.id, direction); if (result.ok) router.refresh(); else toast.error(result.message ?? "Could not move it") })
  const saveRules = () => startTransition(async () => {
    const result = await savePlanRules(plan.id, Object.keys(rules).length ? rules : { match: "all", rules: [] })
    if (result.ok) { toast.success("Saved"); setOpen(false); router.refresh() } else toast.error(result.message ?? "Could not save")
  })

  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
      <div className="flex items-start gap-4">
        <div className="flex shrink-0 flex-col items-center gap-1">
          <span className="flex size-7 items-center justify-center rounded-full bg-[#E9EFFF] text-xs font-bold text-neutral-800">{position}</span>
          <button type="button" aria-label="Try this plan earlier" disabled={pending || position === 1} onClick={() => move("up")} className="rounded p-0.5 text-neutral-500 hover:bg-[#ECF1FF] disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
          <button type="button" aria-label="Try this plan later" disabled={pending || position === total} onClick={() => move("down")} className="rounded p-0.5 text-neutral-500 hover:bg-[#ECF1FF] disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/dashboard/journeys/${plan.id}`} className="truncate text-sm font-bold text-foreground hover:underline">{plan.name}</Link>
            <JourneyStatusBadge status={plan.status} />
            <span className="rounded-md bg-[#ECF1FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">{plan.days} {plan.days === 1 ? "day" : "days"} · {plan.steps} steps</span>
          </div>
          <p className="mt-1.5 text-xs text-neutral-600"><span className="font-semibold text-neutral-800">{plan.purpose === "NURTURE" ? "Who gets it, when a follow-up plan ends without a purchase:" : "Who gets it:"}</span> {plan.rulesText}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Fig label="Joined" value={o.joined} />
            <Fig label="Still following up" value={o.running} />
            <Fig label="Bought" value={o.bought} note={o.boughtPercent === null ? undefined : `${o.boughtPercent}%`} />
            <Fig label="Most buy by day" value={o.eightInTenByDay ?? "–"} note={o.medianDaysToBuy === null ? undefined : `half by day ${o.medianDaysToBuy}`} />
          </div>
          {o.eightInTenByDay !== null && o.bought >= 5 && (
            <p className="mt-2 text-[11px] text-neutral-500">{o.eightInTenByDay < plan.days - 2 ? `8 in 10 buyers bought by day ${o.eightInTenByDay}, so this ${plan.days}-day plan could be shortened.` : "Buyers are spread across the plan, so its length looks right."}</p>
          )}
          {plan.status === "DRAFT" && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">Not live yet. Open the steps, choose the WhatsApp templates, and launch it. Until then new leads skip this plan.</p>}
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <Button asChild size="sm" className="h-8 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-700"><Link href={`/dashboard/journeys/${plan.id}`}>Edit steps</Link></Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)} className="h-8 rounded-lg text-xs font-semibold"><Settings2 className="size-3.5" /> Who gets it</Button>
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-[#DCE3F5] bg-[#FFFFFF] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg text-foreground">Who gets “{plan.name}”</DialogTitle>
            <DialogDescription>New leads get the first plan whose rules fit them. With no rules, a plan is for everyone, so keep that one last.</DialogDescription>
          </DialogHeader>
          <LookupsProvider value={{ ...emptyLookups, ...lookups }}>
            <ConditionEditor config={rules} onChange={setRules} intro="This plan is used when" footer="Checked once, when the lead arrives. Several rules can be combined with “all” or “any”. Leave the list empty to make this the default plan." />
          </LookupsProvider>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl text-xs font-semibold">Cancel</Button>
            <Button type="button" disabled={pending} onClick={saveRules} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Save"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Fig({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <div className="rounded-xl bg-[#F5F8FF] px-3 py-2">
      <p className="text-lg font-extrabold tabular-nums text-foreground">{value}{note && <span className="ml-1.5 text-[10px] font-semibold text-neutral-500">{note}</span>}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
    </div>
  )
}
