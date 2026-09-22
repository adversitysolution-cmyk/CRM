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
import { updateLeadContact } from "@/actions/calls"
import type { ActionResult } from "@/actions/auth"
import { Pencil, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function EditLeadDialog({
  leadId,
  name,
  email,
  phone,
}: {
  leadId: string
  name: string | null
  email: string | null
  phone: string | null
}) {
  const [open, setOpen] = React.useState(false)
  const [state, formAction, pending] = useActionState(updateLeadContact, initialState)

  React.useEffect(() => {
    if (state.ok) setOpen(false)
  }, [state])

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 rounded-lg border-[#D8D5CD] bg-white text-[11px] font-semibold hover:bg-[#F4F1EB]"
      >
        <Pencil className="size-3 mr-1" />
        Edit details
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-neutral-900">Edit lead details</DialogTitle>
            <DialogDescription className="text-neutral-600">
              Correct the name, email, or phone on file for this lead.
            </DialogDescription>
          </DialogHeader>
          <form action={formAction} className="space-y-4">
            <input type="hidden" name="leadId" value={leadId} />

            {!state.ok && state.message && (
              <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-red-800 text-xs">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="edit-name" className="text-xs font-semibold text-neutral-700">
                Name
              </Label>
              <Input
                id="edit-name"
                name="name"
                defaultValue={name ?? ""}
                className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-email" className="text-xs font-semibold text-neutral-700">
                Email
              </Label>
              <Input
                id="edit-email"
                name="email"
                type="email"
                defaultValue={email ?? ""}
                className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900"
              />
              {!state.ok && state.fieldErrors?.email && (
                <p className="text-[11px] text-red-600">{state.fieldErrors.email[0]}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-phone" className="text-xs font-semibold text-neutral-700">
                Phone
              </Label>
              <Input
                id="edit-phone"
                name="phone"
                defaultValue={phone ?? ""}
                className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="rounded-xl border-[#D8D5CD] bg-white text-neutral-700 hover:bg-[#F4F1EA] text-xs font-semibold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
