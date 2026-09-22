"use client"

import * as React from "react"
import { useActionState, useEffect, useState } from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { createOrganization } from "@/actions/org"
import { COMPANY_TYPES } from "@/lib/company-types"
import type { ActionResult } from "@/actions/auth"
import { ArrowRight, Globe, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function OnboardingForm() {
  const [state, formAction, pending] = useActionState(createOrganization, initialState)
  const [timezone, setTimezone] = useState("UTC")

  useEffect(() => {
    try {
      setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone)
    } catch {
      // keep UTC default
    }
  }, [])

  return (
    <form action={formAction} className="space-y-4">
      {!state.ok && state.message && (
        <Alert variant="destructive" className="border-rose-200 bg-rose-50 text-rose-800 text-xs">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      {/* Company Name */}
      <div className="space-y-1.5">
        <Label htmlFor="name" className="text-xs font-semibold text-neutral-800">
          Company or Agency Name
        </Label>
        <Input
          id="name"
          name="name"
          placeholder="e.g. Acme Agency, Horizon Real Estate"
          minLength={2}
          maxLength={80}
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        {!state.ok && state.fieldErrors?.name && (
          <p className="text-xs text-rose-600 font-medium">{state.fieldErrors.name[0]}</p>
        )}
      </div>

      {/* Company Type */}
      <div className="space-y-1.5">
        <Label htmlFor="companyType" className="text-xs font-semibold text-neutral-800">
          Industry / Business Category
        </Label>
        <Select name="companyType" defaultValue={COMPANY_TYPES[0]}>
          <SelectTrigger
            id="companyType"
            className="h-10 w-full rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          >
            <SelectValue placeholder="Select industry" />
          </SelectTrigger>
          <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
            {COMPANY_TYPES.map((type) => (
              <SelectItem key={type} value={type} className="text-xs text-neutral-800 focus:bg-neutral-100">
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Time Zone */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="timezone" className="text-xs font-semibold text-neutral-800">
            Primary Time Zone
          </Label>
          <span className="flex items-center gap-1 text-[11px] text-neutral-500">
            <Globe className="size-3" /> Auto-detected
          </span>
        </div>
        <Input
          id="timezone"
          name="timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm font-mono text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        <p className="text-[11px] text-neutral-500 leading-normal">
          Used to calculate daily summary sheets and cutoff times for Excel exports.
        </p>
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
          <span className="flex items-center gap-2">
            <span>Create Workspace</span>
            <ArrowRight className="size-4" />
          </span>
        )}
      </Button>
    </form>
  )
}
