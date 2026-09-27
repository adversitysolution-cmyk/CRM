"use client"

import * as React from "react"
import { useActionState } from "react"
import { CheckCircle2, Loader2, ShieldPlus } from "lucide-react"
import {
  createWorkspaceAdmin,
  type CreateWorkspaceAdminResult,
} from "@/actions/workspace-admins"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { CopyButton } from "@/components/copy-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const initialState: CreateWorkspaceAdminResult = { ok: false }

export function AddWorkspaceAdminDialog() {
  const [open, setOpen] = React.useState(false)

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-10 rounded-xl border-[#D8D5CD] bg-white px-4 text-xs font-semibold text-neutral-800 hover:bg-[#F4F1EA]"
      >
        <ShieldPlus className="mr-1.5 size-3.5" />
        Add administrator
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && <WorkspaceAdminDialogContent onClose={() => setOpen(false)} />}
      </Dialog>
    </>
  )
}

function WorkspaceAdminDialogContent({ onClose }: { onClose: () => void }) {
  const [state, formAction, pending] = useActionState(createWorkspaceAdmin, initialState)

  return (
    <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-md">
      {state.ok && state.data ? (
        <>
          <DialogHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-5" />
            </div>
            <DialogTitle>Administrator added</DialogTitle>
            <DialogDescription>
              {state.data.emailed
                ? "Login details were emailed to the administrator."
                : "Email isn't configured, so share this temporary password directly. It won't be shown again."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-xs">
            <CredentialRow label="Email" value={state.data.email} />
            {!state.data.emailed && (
              <div className="flex items-center justify-between rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-3 py-2.5">
                <span className="text-neutral-500">Temporary password</span>
                <span className="flex items-center gap-2 font-mono font-semibold text-neutral-900">
                  {state.data.password}
                  <CopyButton value={state.data.password} />
                </span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={onClose} className="rounded-xl bg-neutral-900 text-xs font-semibold text-white hover:bg-neutral-800">
              Done
            </Button>
          </DialogFooter>
        </>
      ) : (
        <>
          <DialogHeader>
            <DialogTitle>Add workspace administrator</DialogTitle>
            <DialogDescription>
              Administrators can manage daily CRM operations. Only the workspace owner can add or disable them.
            </DialogDescription>
          </DialogHeader>
          <form action={formAction} className="space-y-4">
            {!state.ok && state.message && (
              <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-xs text-red-800">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="admin-name" className="text-xs font-semibold text-neutral-700">Full name</Label>
              <Input id="admin-name" name="name" required className="h-10 rounded-xl border-[#D8D5CD]" />
              {!state.ok && state.fieldErrors?.name && <p className="text-[11px] text-red-600">{state.fieldErrors.name[0]}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-email" className="text-xs font-semibold text-neutral-700">Email</Label>
              <Input id="admin-email" name="email" type="email" required className="h-10 rounded-xl border-[#D8D5CD]" />
              {!state.ok && state.fieldErrors?.email && <p className="text-[11px] text-red-600">{state.fieldErrors.email[0]}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-title" className="text-xs font-semibold text-neutral-700">
                Job title <span className="font-normal text-neutral-400">(optional)</span>
              </Label>
              <Input id="admin-title" name="title" placeholder="e.g. Sales Manager" className="h-10 rounded-xl border-[#D8D5CD]" />
            </div>
            <Alert className="border-amber-200 bg-amber-50/70 text-xs text-amber-900">
              <AlertDescription>
                This role can configure pipelines, sources, automations and teams, and can manage every lead in this workspace.
              </AlertDescription>
            </Alert>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} className="rounded-xl border-[#D8D5CD] text-xs font-semibold">
                Cancel
              </Button>
              <Button type="submit" disabled={pending} className="rounded-xl bg-neutral-900 text-xs font-semibold text-white hover:bg-neutral-800">
                {pending ? <Loader2 className="size-4 animate-spin" /> : "Add administrator"}
              </Button>
            </DialogFooter>
          </form>
        </>
      )}
    </DialogContent>
  )
}

function CredentialRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-3 py-2.5">
      <span className="text-neutral-500">{label}</span>
      <span className="font-mono font-semibold text-neutral-900">{value}</span>
    </div>
  )
}
