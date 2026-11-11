"use client"

import * as React from "react"
import { toast } from "sonner"
import { setAvailability } from "@/actions/ownership-settings"
import { Switch } from "@/components/ui/switch"

/** "Taking new leads". Switch it off when away; new leads and late replies skip you. */
export function AvailabilityToggle({ userId, available, label = true }: { userId: string; available: boolean; label?: boolean }) {
  const [checked, setChecked] = React.useState(available)
  const [pending, startTransition] = React.useTransition()
  return (
    <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-700">
      <Switch
        checked={checked}
        disabled={pending}
        onCheckedChange={(next) => {
          setChecked(next)
          startTransition(async () => {
            const result = await setAvailability(userId, next)
            if (!result.ok) {
              setChecked(!next)
              toast.error(result.message ?? "Could not change availability")
            } else toast.success(next ? "You will receive new leads" : "You are away: new leads will skip you")
          })
        }}
      />
      {label && (checked ? "Taking new leads" : "Away")}
    </label>
  )
}
