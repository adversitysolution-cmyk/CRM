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
import { Pencil, Loader2, Lock } from "lucide-react"

const initialState: ActionResult = { ok: false }

/**
 * Owners and admins edit the details as they are. Telecallers and team members never receive the real email
 * or phone: they see a masked hint and can only replace a wrong value, so the data cannot be read back out.
 */
function HiddenField({ id, label, hint, replacing, onToggle, children }: { id: string; label: string; hint: string | null; replacing: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold text-neutral-700">{label}</Label>
      {replacing ? (
        <div className="flex items-center gap-2">
          <div className="flex-1">{children}</div>
          <Button type="button" variant="ghost" onClick={onToggle} className="h-10 rounded-xl px-3 text-xs text-neutral-600">Keep current</Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] px-3 py-2">
          <span className="flex min-w-0 items-center gap-2 text-sm text-neutral-700">
            <Lock className="size-3.5 shrink-0 text-neutral-400" />
            <span className="truncate font-mono text-xs">{hint ?? "Not on file"}</span>
          </span>
          <Button type="button" variant="outline" onClick={onToggle} className="h-8 rounded-lg border-[#C7D1EE] bg-white px-3 text-[11px] font-semibold hover:bg-[#ECF1FF]">{hint ? "Replace" : "Add"}</Button>
        </div>
      )}
    </div>
  )
}

export function EditLeadDialog({
  leadId,
  name,
  email,
  phone,
  masked = false,
  emailHint = null,
  phoneHint = null,
}: {
  leadId: string
  name: string | null
  email: string | null
  phone: string | null
  masked?: boolean
  emailHint?: string | null
  phoneHint?: string | null
}) {
  const [open, setOpen] = React.useState(false)
  const [replaceEmail, setReplaceEmail] = React.useState(false)
  const [replacePhone, setReplacePhone] = React.useState(false)
  const [state, formAction, pending] = useActionState(updateLeadContact, initialState)

  React.useEffect(() => {
    if (state.ok) {
      setOpen(false)
      setReplaceEmail(false)
      setReplacePhone(false)
    }
  }, [state])

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold hover:bg-[#ECF1FF]"
      >
        <Pencil className="size-3 mr-1" />
        Edit details
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-foreground">Edit lead details</DialogTitle>
            <DialogDescription className="text-neutral-600">
              {masked
                ? "For privacy the email and phone on file are hidden. If one is wrong, replace it."
                : "Correct the name, email, or phone on file for this lead."}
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
                className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground"
              />
            </div>
            {masked ? (
              <>
                <HiddenField id="edit-email" label="Email" hint={emailHint} replacing={replaceEmail} onToggle={() => setReplaceEmail((v) => !v)}>
                  <Input id="edit-email" name="email" type="email" autoFocus autoComplete="off" placeholder="Enter the correct email" className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground" />
                </HiddenField>
                {!state.ok && state.fieldErrors?.email && <p className="text-[11px] text-red-600">{state.fieldErrors.email[0]}</p>}
                <HiddenField id="edit-phone" label="Phone" hint={phoneHint} replacing={replacePhone} onToggle={() => setReplacePhone((v) => !v)}>
                  <Input id="edit-phone" name="phone" type="tel" autoFocus autoComplete="off" placeholder="Enter the correct number" className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground" />
                </HiddenField>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-email" className="text-xs font-semibold text-neutral-700">Email</Label>
                  <Input id="edit-email" name="email" type="email" defaultValue={email ?? ""} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground" />
                  {!state.ok && state.fieldErrors?.email && <p className="text-[11px] text-red-600">{state.fieldErrors.email[0]}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-phone" className="text-xs font-semibold text-neutral-700">Phone</Label>
                  <Input id="edit-phone" name="phone" defaultValue={phone ?? ""} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground" />
                </div>
              </>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="rounded-xl border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF] text-xs font-semibold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="rounded-xl bg-brand text-white hover:bg-brand-700 text-xs font-semibold"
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
