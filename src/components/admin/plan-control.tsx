"use client"

import * as React from "react"
import { useActionState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { adminSetPlan } from "@/actions/admin"
import type { ActionResult } from "@/actions/auth"
import { PLAN_LABEL } from "@/lib/plan"
import { Pencil, Loader2 } from "lucide-react"
import type { Plan } from "@prisma/client"

const initialState: ActionResult = { ok: false }

const PLAN_STYLES: Record<Plan, string> = {
  BASIC: "border-neutral-200 bg-neutral-50 text-neutral-700",
  PRO: "border-violet-200 bg-violet-50 text-violet-700",
  ENTERPRISE: "border-amber-200 bg-amber-50 text-amber-700",
}

export function PlanControl({
  organizationId,
  organizationName,
  plan,
}: {
  organizationId: string
  organizationName: string
  plan: Plan
}) {
  const [open, setOpen] = React.useState(false)
  const [nextPlan, setNextPlan] = React.useState<Plan>(plan)
  const [state, formAction, pending] = useActionState(adminSetPlan, initialState)

  React.useEffect(() => {
    if (state.ok) setOpen(false)
  }, [state])

  return (
    <>
      <div className="flex items-center gap-2">
        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${PLAN_STYLES[plan]}`}>
          {PLAN_LABEL[plan]}
        </span>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => {
            setNextPlan(plan)
            setOpen(true)
          }}
          className="size-6 rounded-md text-neutral-400 hover:text-neutral-900"
        >
          <Pencil className="size-3" />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border border-[#E2DFD8] bg-white text-neutral-900 sm:max-w-md shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-neutral-900 text-lg font-bold">
              Change {organizationName}&apos;s plan
            </DialogTitle>
            <DialogDescription className="text-neutral-600 text-xs sm:text-sm">
              Controls which stage actions (WhatsApp, email, meetings, quotations, payments, webhooks) this
              org is allowed to switch on. Downgrading takes effect immediately, including on a stage that
              already had a now-unavailable action switched on.
            </DialogDescription>
          </DialogHeader>

          <form action={formAction} className="space-y-4 pt-2">
            <input type="hidden" name="organizationId" value={organizationId} />
            <input type="hidden" name="plan" value={nextPlan} />

            <Select value={nextPlan} onValueChange={(v) => setNextPlan(v as Plan)}>
              <SelectTrigger className="h-10 w-full rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
                {(["BASIC", "PRO", "ENTERPRISE"] as const).map((p) => (
                  <SelectItem key={p} value={p} className="text-sm text-neutral-800 focus:bg-neutral-100">
                    {PLAN_LABEL[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {!state.ok && state.message && (
              <Alert variant="destructive" className="rounded-xl border border-red-200 bg-red-50/80 text-red-800 text-xs p-3">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            )}

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="rounded-xl border-[#D8D5CD] bg-white text-neutral-700 hover:bg-[#F4F1EA] shadow-2xs text-xs font-semibold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pending || nextPlan === plan}
                className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 shadow-2xs text-xs font-semibold cursor-pointer"
              >
                {pending ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Saving…
                  </span>
                ) : (
                  "Save plan"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
