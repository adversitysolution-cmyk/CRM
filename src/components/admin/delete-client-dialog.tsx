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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { adminDeleteOrganization } from "@/actions/admin"
import type { ActionResult } from "@/actions/auth"
import { Trash2, Loader2, AlertTriangle } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function DeleteClientDialog({
  organizationId,
  organizationName,
  ownerEmail,
}: {
  organizationId: string
  organizationName: string
  ownerEmail: string | null
}) {
  const [open, setOpen] = React.useState(false)
  const [confirmText, setConfirmText] = React.useState("")
  const [state, formAction, pending] = useActionState(adminDeleteOrganization, initialState)

  const canDelete = confirmText.trim() === organizationName

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        variant="outline"
        className="rounded-xl border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100 hover:text-red-800 text-xs font-semibold h-10 px-4 transition-colors shadow-2xs cursor-pointer"
      >
        <Trash2 className="size-3.5 mr-1.5" />
        Delete client
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border border-[#E2DFD8] bg-white text-neutral-900 sm:max-w-md shadow-xl">
          <DialogHeader>
            <div className="flex size-10 items-center justify-center rounded-xl bg-red-50 text-red-600 mb-2 border border-red-100">
              <AlertTriangle className="size-5" />
            </div>
            <DialogTitle className="text-neutral-900 text-lg font-bold">Delete {organizationName}?</DialogTitle>
            <DialogDescription className="text-neutral-600 text-xs sm:text-sm">
              This permanently deletes the workspace, its leads, sources, and API keys. This action cannot be
              undone.
              {ownerEmail && (
                <>
                  {" "}
                  An automated email will be dispatched to <span className="font-mono text-neutral-900 font-semibold">{ownerEmail}</span>{" "}
                  confirming their workspace deletion.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <form action={formAction} className="space-y-4 pt-2">
            <input type="hidden" name="organizationId" value={organizationId} />

            {!state.ok && state.message && (
              <Alert variant="destructive" className="rounded-xl border border-red-200 bg-red-50/80 text-red-800 text-xs p-3">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="confirmName" className="text-xs font-semibold text-neutral-700">
                Type <span className="font-mono font-bold text-red-600">{organizationName}</span> to confirm
              </Label>
              <Input
                id="confirmName"
                name="confirmName"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                autoComplete="off"
                className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-600 focus:ring-1 focus:ring-red-600 shadow-2xs"
              />
            </div>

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
                disabled={!canDelete || pending}
                className="rounded-xl bg-red-600 text-white hover:bg-red-700 shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer"
              >
                {pending ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Deleting…
                  </span>
                ) : (
                  "Permanently delete"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
