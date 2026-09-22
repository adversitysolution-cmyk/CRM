"use client"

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
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <Label htmlFor="name">Company name</Label>
        <Input id="name" name="name" minLength={2} maxLength={80} required />
        {!state.ok && state.fieldErrors?.name && (
          <p className="text-destructive text-sm">{state.fieldErrors.name[0]}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="companyType">Company type</Label>
        <Select name="companyType" defaultValue={COMPANY_TYPES[0]}>
          <SelectTrigger id="companyType" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMPANY_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="timezone">Time zone</Label>
        <Input
          id="timezone"
          name="timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          required
        />
        <p className="text-muted-foreground text-xs">
          Detected automatically. Used for exports and date filters.
        </p>
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Setting up…" : "Create workspace"}
      </Button>
    </form>
  )
}
