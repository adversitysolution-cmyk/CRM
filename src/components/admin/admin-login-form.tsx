"use client"

import * as React from "react"
import { useActionState } from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { adminLogIn } from "@/actions/admin"
import type { ActionResult } from "@/actions/auth"
import { Eye, EyeOff, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function AdminLoginForm() {
  const [state, formAction, pending] = useActionState(adminLogIn, initialState)
  const [showPassword, setShowPassword] = React.useState(false)

  return (
    <form action={formAction} className="space-y-4">
      {!state.ok && state.message && (
        <Alert variant="destructive" className="rounded-xl border-red-200 bg-red-50/80 text-red-800 text-xs p-3.5">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="email" className="text-xs font-semibold text-neutral-700">
          Admin Email
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          placeholder="admin@leadhub.internal"
          autoComplete="email"
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 shadow-2xs"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password" className="text-xs font-semibold text-neutral-700">
          Password
        </Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            autoComplete="current-password"
            required
            className="h-10 rounded-xl border-[#D8D5CD] bg-white pr-10 pl-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 shadow-2xs"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
            tabIndex={-1}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      <Button
        type="submit"
        disabled={pending}
        className="w-full h-11 rounded-xl bg-neutral-900 text-sm font-semibold text-white shadow-2xs transition-all hover:bg-neutral-800 cursor-pointer mt-2"
      >
        {pending ? (
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" />
            Verifying…
          </span>
        ) : (
          "Sign In to Admin"
        )}
      </Button>
    </form>
  )
}
