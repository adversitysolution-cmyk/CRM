"use client"

import { useActionState, useEffect } from "react"
import { toast } from "sonner"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { updateOrganization } from "@/actions/settings"
import { COMPANY_TYPES } from "@/lib/company-types"
import type { ActionResult } from "@/actions/auth"

const initialState: ActionResult = { ok: false }

export function CompanySettingsForm({
  name,
  companyType,
  timezone,
  businessDescription,
  disabled,
}: {
  name: string
  companyType: string
  timezone: string
  businessDescription: string | null
  disabled: boolean
}) {
  const [state, formAction, pending] = useActionState(updateOrganization, initialState)

  useEffect(() => {
    if (state.ok) toast.success("Company settings updated")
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
            <Label htmlFor="name" className="text-xs font-semibold text-neutral-700">Company name</Label>
            <Input
              id="name"
              name="name"
              defaultValue={name}
              disabled={disabled}
              required
              className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            />
            {!state.ok && state.fieldErrors?.name && (
              <p className="text-xs text-red-600">{state.fieldErrors.name[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="companyType" className="text-xs font-semibold text-neutral-700">Company type / Sector</Label>
            <Select name="companyType" defaultValue={companyType} disabled={disabled}>
              <SelectTrigger id="companyType" className="h-10 w-full rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-lg">
                {COMPANY_TYPES.map((type) => (
                  <SelectItem key={type} value={type} className="text-sm">
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!state.ok && state.fieldErrors?.companyType && (
              <p className="text-xs text-red-600">{state.fieldErrors.companyType[0]}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="timezone" className="text-xs font-semibold text-neutral-700">Time zone</Label>
          <Input
            id="timezone"
            name="timezone"
            defaultValue={timezone}
            disabled={disabled}
            required
            placeholder="e.g. Asia/Kolkata, America/New_York, UTC"
            className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          />
          <p className="text-[11px] text-neutral-500">
            Standard IANA timezone identifier for lead timestamps and reports.
          </p>
          {!state.ok && state.fieldErrors?.timezone && (
            <p className="text-xs text-red-600">{state.fieldErrors.timezone[0]}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="businessDescription" className="text-xs font-semibold text-neutral-700">
            What does your business do?
          </Label>
          <Textarea
            id="businessDescription"
            name="businessDescription"
            defaultValue={businessDescription ?? ""}
            disabled={disabled}
            placeholder="e.g. We sell 2-3 BHK apartments in Bangalore, price range 80L-1.5Cr, targeting first-time home buyers."
            className="min-h-24 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          />
          <p className="text-[11px] text-neutral-500">
            Used to ground every AI-generated call script, WhatsApp message and email in what you actually sell —
            the more specific, the better the drafts.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#F0EDE6] bg-[#FCFBF9] px-6 py-3.5">
        <p className="text-xs text-neutral-500">
          {disabled
            ? "Only workspace owners and admins can update company details."
            : "Visible in reports and dashboard views."}
        </p>
        {!disabled && (
          <Button
            type="submit"
            disabled={pending}
            className="w-full sm:w-auto h-9 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs shadow-2xs transition-colors"
          >
            {pending ? "Saving…" : "Save changes"}
          </Button>
        )}
      </div>
    </form>
  )
}
