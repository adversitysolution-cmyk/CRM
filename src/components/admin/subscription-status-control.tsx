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
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { adminSetSubscriptionStatus } from "@/actions/admin"
import type { ActionResult } from "@/actions/auth"
import { PauseCircle, PlayCircle, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PAST_DUE: "border-amber-200 bg-amber-50 text-amber-700",
  SUSPENDED: "border-red-200 bg-red-50 text-red-700",
}

export function SubscriptionStatusControl({
  organizationId,
  organizationName,
  subscriptionStatus,
}: {
  organizationId: string
  organizationName: string
  subscriptionStatus: string
}) {
  const [open, setOpen] = React.useState(false)
  const [state, formAction, pending] = useActionState(adminSetSubscriptionStatus, initialState)
  const isSuspended = subscriptionStatus === "SUSPENDED"

  React.useEffect(() => {
    if (state.ok) setOpen(false)
  }, [state])

  return (
    <>
      <div className="flex items-center gap-2">
        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[subscriptionStatus] ?? STATUS_STYLES.ACTIVE}`}>
          {subscriptionStatus.replace(/_/g, " ")}
        </span>
        <Button
          onClick={() => setOpen(true)}
          variant="outline"
          className={
            isSuspended
              ? "rounded-xl border border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold h-10 px-4 shadow-2xs cursor-pointer"
              : "rounded-xl border border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100 text-xs font-semibold h-10 px-4 shadow-2xs cursor-pointer"
          }
        >
          {isSuspended ? (
            <>
              <PlayCircle className="size-3.5 mr-1.5" />
              Restore access
            </>
          ) : (
            <>
              <PauseCircle className="size-3.5 mr-1.5" />
              Suspend service
            </>
          )}
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border border-[#E2DFD8] bg-white text-neutral-900 sm:max-w-md shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-neutral-900 text-lg font-bold">
              {isSuspended ? `Restore access for ${organizationName}?` : `Suspend ${organizationName}?`}
            </DialogTitle>
            <DialogDescription className="text-neutral-600 text-xs sm:text-sm">
              {isSuspended
                ? "Every member of this workspace regains normal access immediately."
                : "Every member of this workspace will see a paused-service notice instead of their dashboard, immediately. No data is deleted, and this is fully reversible."}
            </DialogDescription>
          </DialogHeader>

          <form action={formAction} className="space-y-4 pt-2">
            <input type="hidden" name="organizationId" value={organizationId} />
            <input type="hidden" name="status" value={isSuspended ? "ACTIVE" : "SUSPENDED"} />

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
                disabled={pending}
                className={
                  isSuspended
                    ? "rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 shadow-2xs text-xs font-semibold cursor-pointer"
                    : "rounded-xl bg-amber-600 text-white hover:bg-amber-700 shadow-2xs text-xs font-semibold cursor-pointer"
                }
              >
                {pending ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Saving…
                  </span>
                ) : isSuspended ? (
                  "Restore access"
                ) : (
                  "Suspend service"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
