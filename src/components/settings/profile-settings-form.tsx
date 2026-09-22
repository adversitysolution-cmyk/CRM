"use client"

import { useActionState, useEffect } from "react"
import { toast } from "sonner"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { updateProfile } from "@/actions/settings"
import type { ActionResult } from "@/actions/auth"

const initialState: ActionResult = { ok: false }

export function ProfileSettingsForm({ name, email }: { name: string; email: string }) {
  const [state, formAction, pending] = useActionState(updateProfile, initialState)

  useEffect(() => {
    if (state.ok) toast.success("Profile updated")
  }, [state])

  return (
    <form action={formAction} className="overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs">
      <div className="p-6 sm:p-7 space-y-5">
        {!state.ok && state.message && (
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-700">
            {state.message}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <Label htmlFor="profile-name" className="text-xs font-semibold text-neutral-700">Display name</Label>
            <Input
              id="profile-name"
              name="name"
              defaultValue={name}
              required
              className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            />
            {!state.ok && state.fieldErrors?.name && (
              <p className="text-xs text-red-600">{state.fieldErrors.name[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="profile-email" className="text-xs font-semibold text-neutral-700">Email address</Label>
              <span className="text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Primary login</span>
            </div>
            <Input
              id="profile-email"
              value={email}
              disabled
              readOnly
              className="h-10 rounded-xl border-[#E2DFD8] bg-[#F7F5F0] text-sm text-neutral-600 cursor-not-allowed"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#F0EDE6] bg-[#FCFBF9] px-6 py-3.5">
        <p className="text-xs text-neutral-500">
          Your email address is your authentication identity.
        </p>
        <Button
          type="submit"
          disabled={pending}
          className="w-full sm:w-auto h-9 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs shadow-2xs transition-colors"
        >
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  )
}
