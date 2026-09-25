"use client"

import * as React from "react"
import { useActionState } from "react"
import { IndianRupee, Loader2 } from "lucide-react"
import {
  updateLeadEstimate,
  type UpdateLeadEstimateResult,
} from "@/actions/calls"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const initialState: UpdateLeadEstimateResult = { ok: false }

export function LeadValueEstimateForm({ leadId }: { leadId: string }) {
  const [state, action, pending] = useActionState(updateLeadEstimate, initialState)
  const [amount, setAmount] = React.useState("")

  React.useEffect(() => {
    if (state.ok) setAmount("")
  }, [state])

  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
      <div className="mb-3 flex items-start gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#F4F1EA] text-neutral-700">
          <IndianRupee className="size-4" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-neutral-900">Submit lead estimate</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-500">
            Enter your latest estimate. The saved amount is visible only to the workspace Owner and Admin on the pipeline board.
          </p>
        </div>
      </div>

      <form action={action} className="space-y-2.5">
        <input type="hidden" name="leadId" value={leadId} />
        <div className="space-y-1.5">
          <Label htmlFor="estimated-lead-value" className="text-xs font-semibold text-neutral-700">
            Estimated value
          </Label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-neutral-500">₹</span>
            <Input
              id="estimated-lead-value"
              name="estimatedValue"
              type="number"
              min="1"
              max="999999999"
              step="1"
              required
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="Enter estimated amount"
              className="h-10 rounded-xl border-[#D8D5CD] bg-white pl-7 text-sm text-neutral-900"
            />
          </div>
          {!state.ok && state.fieldErrors?.estimatedValue && (
            <p className="text-[11px] text-red-600">{state.fieldErrors.estimatedValue[0]}</p>
          )}
        </div>

        {!state.ok && state.message && (
          <p className="text-[11px] text-red-600">{state.message}</p>
        )}
        {state.ok && (
          <p className="text-[11px] font-medium text-emerald-700">
            Estimate submitted to the pipeline board.
          </p>
        )}

        <Button
          type="submit"
          disabled={pending || amount.trim() === ""}
          className="h-9 w-full rounded-xl bg-neutral-900 text-xs font-semibold text-white hover:bg-neutral-800"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : "Submit estimate"}
        </Button>
      </form>
    </div>
  )
}
