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
import { Pencil, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export type PlanOption = { key: string; name: string; isCustom: boolean }

export function PlanControl({
  organizationId,
  organizationName,
  planKey,
  planName,
  planVersion,
  latestVersion,
  options,
}: {
  organizationId: string
  organizationName: string
  planKey: string
  planName: string
  /** The version this client is on, and the newest version of that plan. */
  planVersion: number
  latestVersion: number
  options: PlanOption[]
}) {
  const [open, setOpen] = React.useState(false)
  const [nextPlan, setNextPlan] = React.useState<string>(planKey)
  const [state, formAction, pending] = useActionState(adminSetPlan, initialState)

  React.useEffect(() => {
    if (state.ok) setOpen(false)
  }, [state])

  return (
    <>
      <div className="flex items-center gap-2">
        <span className="rounded-md border border-[#DCE3F5] bg-[#ECF1FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
          {planName}
          {planVersion > 0 && <span className="ml-1 font-normal text-neutral-500">v{planVersion}</span>}
        </span>
        {planVersion > 0 && planVersion < latestVersion && (
          <span title={`This client is on version ${planVersion}. The newest is version ${latestVersion}.`} className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Older version</span>
        )}
        <Button
          size="icon"
          variant="ghost"
          onClick={() => {
            setNextPlan(planKey)
            setOpen(true)
          }}
          className="size-6 rounded-md text-neutral-400 hover:text-foreground"
        >
          <Pencil className="size-3" />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border border-[#DCE3F5] bg-white text-foreground sm:max-w-md shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-foreground text-lg font-bold">
              Change {organizationName}&apos;s plan
            </DialogTitle>
            <DialogDescription className="text-neutral-600 text-xs sm:text-sm">
              Controls which features this client can use and how much of each. A change takes effect on their next
              page load, including for a stage action they had already switched on. Choosing the plan they are
              already on moves them to its newest version.
            </DialogDescription>
          </DialogHeader>

          <form action={formAction} className="space-y-4 pt-2">
            <input type="hidden" name="organizationId" value={organizationId} />
            <input type="hidden" name="plan" value={nextPlan} />

            <Select value={nextPlan} onValueChange={setNextPlan}>
              <SelectTrigger className="h-10 w-full rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
                {options.map((p) => (
                  <SelectItem key={p.key} value={p.key} className="text-sm text-neutral-800 focus:bg-neutral-100">
                    {p.name}{p.isCustom ? " (custom)" : ""}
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
                className="rounded-xl border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF] shadow-2xs text-xs font-semibold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pending || (nextPlan === planKey && planVersion >= latestVersion)}
                className="rounded-xl bg-brand text-white hover:bg-brand-700 shadow-2xs text-xs font-semibold cursor-pointer"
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
