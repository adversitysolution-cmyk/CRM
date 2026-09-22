"use client"

import * as React from "react"
import { setTelecallerActive } from "@/actions/telecallers"
import { Switch } from "@/components/ui/switch"

export function TelecallerActiveToggle({ userId, active }: { userId: string; active: boolean }) {
  const [checked, setChecked] = React.useState(active)
  const [pending, startTransition] = React.useTransition()

  return (
    <Switch
      checked={checked}
      disabled={pending}
      onCheckedChange={(next) => {
        setChecked(next)
        startTransition(async () => {
          const result = await setTelecallerActive(userId, next)
          if (!result.ok) setChecked(!next)
        })
      }}
    />
  )
}
