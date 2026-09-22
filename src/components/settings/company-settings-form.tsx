"use client"

import { useActionState } from "react"
import { toast } from "sonner"
import { useEffect } from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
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
  disabled,
}: {
  name: string
  companyType: string
  timezone: string
  disabled: boolean
}) {
  const [state, formAction, pending] = useActionState(updateOrganization, initialState)

  useEffect(() => {
    if (state.ok) toast.success("Company updated")
  }, [state])

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Company name</Label>
        <Input id="name" name="name" defaultValue={name} disabled={disabled} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="companyType">Company type</Label>
        <Select name="companyType" defaultValue={companyType} disabled={disabled}>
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
        <Input id="timezone" name="timezone" defaultValue={timezone} disabled={disabled} required />
      </div>
      {!disabled && (
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      )}
    </form>
  )
}
