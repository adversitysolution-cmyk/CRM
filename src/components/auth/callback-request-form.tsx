"use client"

import * as React from "react"
import { useActionState } from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { requestCallback } from "@/actions/callback-requests"
import type { ActionResult } from "@/actions/auth"
import { CheckCircle2, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function CallbackRequestForm() {
  const [state, formAction, pending] = useActionState(requestCallback, initialState)

  if (state.ok) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <div className="flex size-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="size-5.5" />
        </div>
        <h2 className="text-lg font-bold text-neutral-900">Thanks — we&apos;ll be in touch</h2>
        <p className="max-w-xs text-xs text-neutral-600">
          Someone from our team will call or email you shortly to set up your workspace on the right plan.
        </p>
      </div>
    )
  }

  return (
    <form action={formAction} className="space-y-4">
      {!state.ok && state.message && (
        <Alert variant="destructive" className="border-rose-200 bg-rose-50 text-rose-800 text-xs">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="name" className="text-xs font-semibold text-neutral-800">
          Full name
        </Label>
        <Input
          id="name"
          name="name"
          placeholder="e.g. Sarah Connor"
          autoComplete="name"
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        {!state.ok && state.fieldErrors?.name && (
          <p className="text-xs text-rose-600 font-medium">{state.fieldErrors.name[0]}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email" className="text-xs font-semibold text-neutral-800">
          Work email
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          placeholder="name@company.com"
          autoComplete="email"
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        {!state.ok && state.fieldErrors?.email && (
          <p className="text-xs text-rose-600 font-medium">{state.fieldErrors.email[0]}</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="phone" className="text-xs font-semibold text-neutral-800">
            Phone (optional)
          </Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            placeholder="+91…"
            autoComplete="tel"
            className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="companyName" className="text-xs font-semibold text-neutral-800">
            Company (optional)
          </Label>
          <Input
            id="companyName"
            name="companyName"
            placeholder="Company name"
            className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="message" className="text-xs font-semibold text-neutral-800">
          What are you looking for? (optional)
        </Label>
        <Textarea
          id="message"
          name="message"
          placeholder="Team size, lead sources you use, anything that helps us prep for the call…"
          className="min-h-20 rounded-xl border-[#D8D5CD] bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
      </div>

      <Button
        type="submit"
        disabled={pending}
        className="w-full h-11 rounded-xl bg-neutral-900 text-sm font-semibold text-white shadow-sm transition-all hover:bg-neutral-800 hover:shadow-md cursor-pointer mt-2"
      >
        {pending ? (
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" />
            Sending...
          </span>
        ) : (
          "Request a callback"
        )}
      </Button>
    </form>
  )
}
