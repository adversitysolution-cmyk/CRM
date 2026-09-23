"use client"

import { useActionState } from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { completeForcedPasswordChange } from "@/actions/auth"
import type { ActionResult } from "@/actions/auth"
import { Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function SetPasswordForm() {
  const [state, formAction, pending] = useActionState(completeForcedPasswordChange, initialState)

  return (
    <form action={formAction} className="space-y-4">
      {!state.ok && state.message && (
        <Alert variant="destructive" className="border-rose-200 bg-rose-50 text-rose-800 text-xs">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="newPassword" className="text-xs font-semibold text-neutral-800">
          New password
        </Label>
        <Input
          id="newPassword"
          name="newPassword"
          type="password"
          minLength={10}
          required
          placeholder="Min 10 characters"
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        {!state.ok && state.fieldErrors?.newPassword && (
          <p className="text-xs text-rose-600 font-medium">{state.fieldErrors.newPassword[0]}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="confirmPassword" className="text-xs font-semibold text-neutral-800">
          Confirm new password
        </Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          placeholder="Re-enter new password"
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        {!state.ok && state.fieldErrors?.confirmPassword && (
          <p className="text-xs text-rose-600 font-medium">{state.fieldErrors.confirmPassword[0]}</p>
        )}
      </div>

      <Button
        type="submit"
        disabled={pending}
        className="w-full h-10 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-sm shadow-2xs transition-colors"
      >
        {pending ? (
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" />
            Saving…
          </span>
        ) : (
          "Set password and continue"
        )}
      </Button>
    </form>
  )
}
