"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { formatDistanceToNow } from "date-fns"
import { Loader2, Pause, Play, Square } from "lucide-react"
import { resumeAutomation, stopAutomation } from "@/actions/lead-automation"
import { changeLeadPlan, shiftPlanStep, skipPlanStep } from "@/actions/lead-plans"
import { Button } from "@/components/ui/button"
import { HOLD_REASON_TEXT } from "@/lib/journeys/whatsapp-rules"

export type AutomationRow = {
  id: string
  journeyId: string
  journeyName: string
  status: "ACTIVE" | "WAITING" | "ON_HOLD"
  heldAt: string | null
  heldReason: string | null
  /** Set for follow-up plans: where the lead is in it. */
  plan?: { day: number; days: number; nextText: string }
}
export type PlanChoice = { id: string; name: string }

/** The automatic journeys a lead is in, and what a person can do about them: resume the ones on hold, or stop them all. */
export function AutomationCard({ leadId, rows, plans = [] }: { leadId: string; rows: AutomationRow[]; plans?: PlanChoice[] }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const onHold = rows.filter((row) => row.status === "ON_HOLD")
  const current = rows.find((row) => row.plan)
  const others = plans.filter((plan) => plan.id !== current?.journeyId)
  const [target, setTarget] = React.useState("")

  function run(action: () => Promise<{ ok: boolean; message?: string }>, done: string) {
    startTransition(async () => {
      const result = await action()
      if (result.ok) { toast.success(done); router.refresh() } else toast.error(result.message ?? "Something went wrong")
    })
  }

  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <h3 className="mb-1 text-base font-bold text-foreground">Follow-up and automatic messages</h3>
      <p className="mb-3 text-xs text-neutral-500">
        {onHold.length ? "Put on hold because a person got involved. They will not send until you resume them." : "These journeys are sending to this person on their own. They pause by themselves when someone replies or calls."}
      </p>
      <ul className="space-y-2 text-xs">
        {rows.map((row) => (
          <li key={row.id} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{row.journeyName}</p>
              {row.plan && <p className="text-neutral-600">Day {row.plan.day} of {row.plan.days}. {row.plan.nextText}</p>}
              {row.plan && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button type="button" disabled={pending} onClick={() => run(() => shiftPlanStep(leadId, row.id, -1), "Next step moved a day earlier")} className="rounded-md border border-[#C7D1EE] px-2 py-0.5 text-[11px] font-semibold text-neutral-700 hover:bg-[#ECF1FF] disabled:opacity-50">1 day earlier</button>
                  <button type="button" disabled={pending} onClick={() => run(() => shiftPlanStep(leadId, row.id, 1), "Next step moved a day later")} className="rounded-md border border-[#C7D1EE] px-2 py-0.5 text-[11px] font-semibold text-neutral-700 hover:bg-[#ECF1FF] disabled:opacity-50">1 day later</button>
                  <button type="button" disabled={pending} onClick={() => run(() => skipPlanStep(leadId, row.id), "Step skipped")} className="rounded-md border border-[#C7D1EE] px-2 py-0.5 text-[11px] font-semibold text-neutral-700 hover:bg-[#ECF1FF] disabled:opacity-50">Skip this step</button>
                </div>
              )}
              {row.status === "ON_HOLD" && <p className="text-neutral-500">On hold {row.heldAt ? formatDistanceToNow(new Date(row.heldAt), { addSuffix: true }) : ""}{row.heldReason ? `, because ${HOLD_REASON_TEXT[row.heldReason] ?? "someone got involved"}` : ""}</p>}
            </div>
            <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${row.status === "ON_HOLD" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-sky-200 bg-sky-50 text-sky-700"}`}>{row.status === "ON_HOLD" ? "On hold" : "Running"}</span>
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <div className="mt-4 flex items-center gap-2">
          <select aria-label="Follow-up plan" value={target} onChange={(event) => setTarget(event.target.value)} className="h-8 min-w-0 flex-1 rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs">
            <option value="">{current ? "Move to another plan…" : "Start a follow-up plan…"}</option>
            {others.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
          </select>
          <Button type="button" size="sm" variant="outline" disabled={pending || !target} onClick={() => run(async () => { const result = await changeLeadPlan(leadId, target); return result.ok ? { ok: true } : { ok: false, message: result.message } }, current ? "Moved to the new plan" : "Plan started")} className="h-8 rounded-lg text-xs font-semibold">{current ? "Move" : "Start"}</Button>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {onHold.length > 0 && (
          <Button type="button" size="sm" disabled={pending} onClick={() => run(() => resumeAutomation(leadId), "Automatic messages will carry on shortly")} className="h-8 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-700">
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Resume
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => { if (confirm("Stop all automatic messages to this person for good?")) run(() => stopAutomation(leadId), "Automatic messages stopped") }} className="h-8 rounded-lg text-xs font-semibold">
          {onHold.length ? <Square className="size-3.5" /> : <Pause className="size-3.5" />} Stop for good
        </Button>
      </div>
    </div>
  )
}
