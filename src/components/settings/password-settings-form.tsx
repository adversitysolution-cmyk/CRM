"use client"

import { useActionState, useEffect, useRef } from "react"
import { toast } from "sonner"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { changePassword } from "@/actions/settings"
import type { ActionResult } from "@/actions/auth"

const initialState: ActionResult = { ok: false }

export function PasswordSettingsForm() {
  const [state, formAction, pending] = useActionState(changePassword, initialState)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.ok) {
      toast.success("Password changed. Other sessions have been logged out.")
      formRef.current?.reset()
    }
  }, [state])

  return (
    <form ref={formRef} action={formAction} className="overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs">
      <div className="p-6 sm:p-7 space-y-5">
        {!state.ok && state.message && (
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-700">
            {state.message}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="currentPassword" className="text-xs font-semibold text-neutral-700">Current password</Label>
          <Input
            id="currentPassword"
            name="currentPassword"
            type="password"
            required
            placeholder="Enter your current password"
            className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          />
          {!state.ok && state.fieldErrors?.currentPassword && (
            <p className="text-xs text-red-600">{state.fieldErrors.currentPassword[0]}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <Label htmlFor="newPassword" className="text-xs font-semibold text-neutral-700">New password</Label>
            <Input
              id="newPassword"
              name="newPassword"
              type="password"
              minLength={10}
              required
              placeholder="Min 10 characters"
              className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            />
            {!state.ok && state.fieldErrors?.newPassword && (
              <p className="text-xs text-red-600">{state.fieldErrors.newPassword[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword" className="text-xs font-semibold text-neutral-700">Confirm new password</Label>
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              required
              placeholder="Re-enter new password"
              className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            />
            {!state.ok && state.fieldErrors?.confirmPassword && (
              <p className="text-xs text-red-600">{state.fieldErrors.confirmPassword[0]}</p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#F0EDE6] bg-[#FCFBF9] px-6 py-3.5">
        <p className="text-xs text-neutral-500">
          Must be at least 10 characters. Changing logs out other devices.
        </p>
        <Button
          type="submit"
          disabled={pending}
          className="w-full sm:w-auto h-9 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs shadow-2xs transition-colors"
        >
          {pending ? "Updating…" : "Update password"}
        </Button>
      </div>
    </form>
  )
}
