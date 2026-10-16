"use client"

import * as React from "react"
import { toast } from "sonner"
import { setMeetingHostPermission } from "@/actions/meeting-availability"
import { Switch } from "@/components/ui/switch"

export function MeetingHostToggle({ membershipId, enabled, disabled = false }: { membershipId: string; enabled: boolean; disabled?: boolean }) {
  const [checked, setChecked] = React.useState(enabled)
  const [pending, startTransition] = React.useTransition()
  React.useEffect(() => setChecked(enabled), [enabled])

  return <Switch aria-label="Can host meetings" checked={checked} disabled={pending || disabled} onCheckedChange={(next) => {
    setChecked(next)
    startTransition(async () => {
      const result = await setMeetingHostPermission(membershipId, next)
      if (!result.ok) { setChecked(!next); toast.error(result.message ?? "Could not update meeting access") }
      else toast.success(next ? "Meeting hosting enabled" : "Meeting hosting disabled")
    })
  }} />
}
