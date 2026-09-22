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
        <Alert variant="destructive" className="border-rose-200 bg-rose-50 text-rose-800 text-xs">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="email" className="text-xs font-semibold text-neutral-300">
          Admin Email
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          placeholder="admin@leadhub.internal"
          autoComplete="email"
          required
          className="h-10 rounded-xl border-neutral-700 bg-neutral-900 px-3 text-sm text-white placeholder:text-neutral-500 focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password" className="text-xs font-semibold text-neutral-300">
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
            className="h-10 rounded-xl border-neutral-700 bg-neutral-900 pr-10 pl-3 text-sm text-white placeholder:text-neutral-500 focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 transition-colors"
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
        className="w-full h-11 rounded-xl bg-rose-600 text-sm font-semibold text-white shadow-sm transition-all hover:bg-rose-500 hover:shadow-md cursor-pointer mt-2"
      >
        {pending ? (
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" />
            Verifying...
          </span>
        ) : (
          "Sign In to Admin"
        )}
      </Button>
    </form>
  )
}
