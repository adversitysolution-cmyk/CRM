"use client"

import * as React from "react"
import { useActionState } from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { signUp, type ActionResult } from "@/actions/auth"
import { Check, Eye, EyeOff, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUp, initialState)
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [showPassword, setShowPassword] = React.useState(false)
  const [touched, setTouched] = React.useState({ name: false, email: false, password: false })

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  const isPasswordLongEnough = password.length >= 10
  const hasNumberOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>]/.test(password)

  return (
    <form action={formAction} className="space-y-4">
      {!state.ok && state.message && (
        <Alert variant="destructive" className="border-rose-200 bg-rose-50 text-rose-800 text-xs">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      {/* Full Name */}
      <div className="space-y-1.5">
        <Label htmlFor="name" className="text-xs font-semibold text-neutral-800">
          Full Name
        </Label>
        <Input
          id="name"
          name="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => setTouched((p) => ({ ...p, name: true }))}
          placeholder="e.g. Sarah Connor"
          autoComplete="name"
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        {!state.ok && state.fieldErrors?.name && (
          <p className="text-xs text-rose-600 font-medium">{state.fieldErrors.name[0]}</p>
        )}
      </div>

      {/* Email */}
      <div className="space-y-1.5">
        <Label htmlFor="email" className="text-xs font-semibold text-neutral-800">
          Work Email
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched((p) => ({ ...p, email: true }))}
          placeholder="name@company.com"
          autoComplete="email"
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        {touched.email && email.length > 0 && !isEmailValid && (
          <p className="text-xs text-amber-700 font-medium">Please enter a valid email address.</p>
        )}
        {!state.ok && state.fieldErrors?.email && (
          <p className="text-xs text-rose-600 font-medium">{state.fieldErrors.email[0]}</p>
        )}
      </div>

      {/* Password with visibility toggle */}
      <div className="space-y-1.5">
        <Label htmlFor="password" className="text-xs font-semibold text-neutral-800">
          Password
        </Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((p) => ({ ...p, password: true }))}
            placeholder="At least 10 characters"
            autoComplete="new-password"
            minLength={10}
            required
            className="h-10 rounded-xl border-[#D8D5CD] bg-white pr-10 pl-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-800 transition-colors"
            tabIndex={-1}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>

        {/* Live Password Rules Feedback */}
        <div className="pt-1.5 space-y-1 text-xs">
          <div className="flex items-center gap-1.5">
            <span
              className={`flex size-4 items-center justify-center rounded-full text-[10px] ${
                isPasswordLongEnough
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-neutral-100 text-neutral-400"
              }`}
            >
              <Check className="size-2.5" />
            </span>
            <span className={isPasswordLongEnough ? "text-emerald-800 font-medium" : "text-neutral-500"}>
              Minimum 10 characters
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`flex size-4 items-center justify-center rounded-full text-[10px] ${
                hasNumberOrSymbol
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-neutral-100 text-neutral-400"
              }`}
            >
              <Check className="size-2.5" />
            </span>
            <span className={hasNumberOrSymbol ? "text-emerald-800 font-medium" : "text-neutral-500"}>
              Includes a number or special character (recommended)
            </span>
          </div>
        </div>

        {!state.ok && state.fieldErrors?.password && (
          <p className="text-xs text-rose-600 font-medium">{state.fieldErrors.password[0]}</p>
        )}
      </div>

      {/* Submit Button */}
      <Button
        type="submit"
        disabled={pending}
        className="w-full h-11 rounded-xl bg-neutral-900 text-sm font-semibold text-white shadow-sm transition-all hover:bg-neutral-800 hover:shadow-md cursor-pointer mt-2"
      >
        {pending ? (
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" />
            Creating workspace...
          </span>
        ) : (
          "Create Account"
        )}
      </Button>
    </form>
  )
}
