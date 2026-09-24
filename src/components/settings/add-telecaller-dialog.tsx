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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CopyButton } from "@/components/copy-button"
import { createTelecaller, type CreateTelecallerResult } from "@/actions/telecallers"
import { Plus, Loader2, CheckCircle2 } from "lucide-react"

const initialState: CreateTelecallerResult = { ok: false }

export function AddTelecallerDialog() {
  const [open, setOpen] = React.useState(false)
  const [role, setRole] = React.useState<"TELECALLER" | "MEMBER">("TELECALLER")
  const [state, formAction, pending] = useActionState(createTelecaller, initialState)
  const formRef = React.useRef<HTMLFormElement>(null)

  function close() {
    setOpen(false)
    setRole("TELECALLER")
    formRef.current?.reset()
  }

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 shadow-sm text-xs font-semibold h-10 px-4"
      >
        <Plus className="size-3.5 mr-1.5" />
        Add team member
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) {
            setRole("TELECALLER")
            formRef.current?.reset()
          }
        }}
      >
        <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-md">
          {state.ok && state.data ? (
            <>
              <DialogHeader>
                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 mb-2 border border-emerald-100">
                  <CheckCircle2 className="size-5" />
                </div>
                <DialogTitle className="text-neutral-900">Team member added</DialogTitle>
                <DialogDescription className="text-neutral-600">
                  {state.data.emailed
                    ? "Login details were emailed to them."
                    : "Email isn't configured yet, so share this password with them directly — it won't be shown again."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-3 py-2.5">
                  <span className="text-neutral-500">Email</span>
                  <span className="font-mono font-semibold text-neutral-900">{state.data.email}</span>
                </div>
                {!state.data.emailed && (
                  <div className="flex items-center justify-between rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-3 py-2.5">
                    <span className="text-neutral-500">Password</span>
                    <span className="flex items-center gap-2 font-mono font-semibold text-neutral-900">
                      {state.data.password}
                      <CopyButton value={state.data.password} />
                    </span>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button onClick={close} className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold">
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="text-neutral-900">Add a team member</DialogTitle>
                <DialogDescription className="text-neutral-600">
                  They&apos;ll get their own login, scoped to a queue of leads assigned to them only.
                </DialogDescription>
              </DialogHeader>
              <form ref={formRef} action={formAction} className="space-y-4">
                {!state.ok && state.message && (
                  <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-red-800 text-xs">
                    <AlertDescription>{state.message}</AlertDescription>
                  </Alert>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="tc-name" className="text-xs font-semibold text-neutral-700">
                    Full name
                  </Label>
                  <Input id="tc-name" name="name" required className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900" />
                  {!state.ok && state.fieldErrors?.name && (
                    <p className="text-[11px] text-red-600">{state.fieldErrors.name[0]}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tc-email" className="text-xs font-semibold text-neutral-700">
                    Email
                  </Label>
                  <Input
                    id="tc-email"
                    name="email"
                    type="email"
                    required
                    className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900"
                  />
                  {!state.ok && state.fieldErrors?.email && (
                    <p className="text-[11px] text-red-600">{state.fieldErrors.email[0]}</p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="tc-role" className="text-xs font-semibold text-neutral-700">
                      Role
                    </Label>
                    <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
                      <SelectTrigger id="tc-role" className="h-10 w-full rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="TELECALLER">Telecaller</SelectItem>
                        <SelectItem value="MEMBER">Member</SelectItem>
                      </SelectContent>
                    </Select>
                    <input type="hidden" name="role" value={role} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tc-title" className="text-xs font-semibold text-neutral-700">
                      Title <span className="font-normal text-neutral-400">(optional)</span>
                    </Label>
                    <Input
                      id="tc-title"
                      name="title"
                      placeholder="e.g. Business Developer"
                      className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Title is just a label shown next to their name — it doesn&apos;t change what they can do.
                  A Telecaller only sees their own call queue; a Member also sees Leads, Sources, and Call
                  Reports the way any non-admin staff does.
                </p>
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
                    {pending ? <Loader2 className="size-4 animate-spin" /> : "Add team member"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
