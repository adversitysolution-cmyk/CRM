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
        className="rounded-xl border-rose-900/50 bg-rose-950/30 text-rose-400 hover:bg-rose-950/60 hover:text-rose-300 text-xs font-semibold h-10 px-4"
      >
        <Trash2 className="size-3.5 mr-1.5" />
        Delete client
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-neutral-800 bg-neutral-900 text-neutral-100 sm:max-w-md">
          <DialogHeader>
            <div className="flex size-10 items-center justify-center rounded-xl bg-rose-950/50 text-rose-400 mb-2">
              <AlertTriangle className="size-5" />
            </div>
            <DialogTitle className="text-white">Delete {organizationName}?</DialogTitle>
            <DialogDescription className="text-neutral-400">
              This permanently deletes the workspace, its leads, sources and API keys. This cannot be
              undone.
              {ownerEmail && (
                <>
                  {" "}
                  An email will be sent to <span className="font-mono text-neutral-300">{ownerEmail}</span>{" "}
                  letting them know their account was deleted.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <form action={formAction} className="space-y-4">
            <input type="hidden" name="organizationId" value={organizationId} />

            {!state.ok && state.message && (
              <Alert variant="destructive" className="border-rose-900/50 bg-rose-950/40 text-rose-300 text-xs">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="confirmName" className="text-xs font-semibold text-neutral-300">
                Type <span className="font-mono text-rose-400">{organizationName}</span> to confirm
              </Label>
              <Input
                id="confirmName"
                name="confirmName"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                autoComplete="off"
                className="h-10 rounded-xl border-neutral-700 bg-neutral-950 px-3 text-sm text-white placeholder:text-neutral-600 focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="rounded-xl border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-white"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!canDelete || pending}
                className="rounded-xl bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {pending ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Deleting...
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
