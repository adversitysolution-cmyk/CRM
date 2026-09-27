"use client"

import * as React from "react"
import { useActionState } from "react"
import { toast } from "sonner"
import { ClipboardCheck, Loader2 } from "lucide-react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { saveQualification, type SaveQualificationResult } from "@/actions/calls"
import { BUDGET_RANGES, TIMELINES } from "@/lib/qualification"

const initialState: SaveQualificationResult = { ok: false }

export type QualificationInitial = {
  serviceInterest: string | null
  budgetRange: string | null
  timeline: string | null
  decisionMaker: boolean | null
  qualificationNote: string | null
}

export function QualificationForm({ leadId, initial }: { leadId: string; initial: QualificationInitial }) {
  const [state, formAction, pending] = useActionState(saveQualification, initialState)
  const [serviceInterest, setServiceInterest] = React.useState(initial.serviceInterest ?? "")
  const [budgetRange, setBudgetRange] = React.useState(initial.budgetRange ?? "")
  const [timeline, setTimeline] = React.useState(initial.timeline ?? "")
  const [decisionMaker, setDecisionMaker] = React.useState(
    initial.decisionMaker === null ? "" : String(initial.decisionMaker)
  )

  React.useEffect(() => {
    if (state.ok) {
      setServiceInterest(state.data?.serviceInterest ?? serviceInterest)
      setBudgetRange(state.data?.budgetRange ?? budgetRange)
      setTimeline(state.data?.timeline ?? timeline)
      setDecisionMaker(state.data ? String(state.data.decisionMaker) : decisionMaker)
      toast.success("Qualification saved")
    }
    // These current values are deliberate fallbacks for an older action
    // response and must not make this effect fire while the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
      <div className="mb-3 flex items-start gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#F4F1EA] text-neutral-700">
          <ClipboardCheck className="size-4" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-neutral-900">Qualification</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-500">
            Some stages require this before a lead can move in — it also flows into the handoff payload once
            this lead converts.
          </p>
        </div>
      </div>

      <form action={formAction} className="space-y-3">
        <input type="hidden" name="leadId" value={leadId} />

        <div className="space-y-1.5">
          <Label htmlFor="serviceInterest" className="text-xs font-semibold text-neutral-700">
            Service interest
          </Label>
          <Input
            id="serviceInterest"
            name="serviceInterest"
            value={serviceInterest}
            onChange={(e) => setServiceInterest(e.target.value)}
            placeholder="e.g. Website development, CRM setup"
            className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-neutral-700">Budget range</Label>
            <Select value={budgetRange} onValueChange={setBudgetRange}>
              <SelectTrigger className="h-10 rounded-xl border-[#D8D5CD] bg-white text-xs w-full">
                <SelectValue placeholder="Choose a range" />
              </SelectTrigger>
              <SelectContent>
                {BUDGET_RANGES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input type="hidden" name="budgetRange" value={budgetRange} />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-neutral-700">Timeline</Label>
            <Select value={timeline} onValueChange={setTimeline}>
              <SelectTrigger className="h-10 rounded-xl border-[#D8D5CD] bg-white text-xs w-full">
                <SelectValue placeholder="Choose a timeline" />
              </SelectTrigger>
              <SelectContent>
                {TIMELINES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input type="hidden" name="timeline" value={timeline} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">Decision maker?</Label>
          <Select value={decisionMaker} onValueChange={setDecisionMaker}>
            <SelectTrigger className="h-10 rounded-xl border-[#D8D5CD] bg-white text-xs w-full">
              <SelectValue placeholder="Is this contact the decision maker?" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="true">Yes</SelectItem>
              <SelectItem value="false">No</SelectItem>
            </SelectContent>
          </Select>
          <input type="hidden" name="decisionMaker" value={decisionMaker} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="qualificationNote" className="text-xs font-semibold text-neutral-700">
            Notes (optional)
          </Label>
          <Textarea
            id="qualificationNote"
            name="qualificationNote"
            defaultValue={initial.qualificationNote ?? ""}
            placeholder="Anything else worth capturing for onboarding later?"
            className="min-h-16 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900"
          />
        </div>

        {!state.ok && state.message && <p className="text-[11px] text-red-600">{state.message}</p>}

        <Button
          type="submit"
          disabled={pending || !serviceInterest.trim() || !budgetRange || !timeline || !decisionMaker}
          className="h-9 w-full rounded-xl bg-neutral-900 text-xs font-semibold text-white hover:bg-neutral-800"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : "Save qualification"}
        </Button>
      </form>
    </div>
  )
}
