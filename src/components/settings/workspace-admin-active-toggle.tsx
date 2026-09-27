"use client"

import * as React from "react"
import { toast } from "sonner"
import { setWorkspaceAdminActive } from "@/actions/workspace-admins"
import { Switch } from "@/components/ui/switch"

export function WorkspaceAdminActiveToggle({ userId, active }: { userId: string; active: boolean }) {
  const [checked, setChecked] = React.useState(active)
  const [pending, startTransition] = React.useTransition()

  return (
    <Switch
      checked={checked}
      disabled={pending}
      aria-label={checked ? "Disable administrator" : "Enable administrator"}
      onCheckedChange={(next) => {
        setChecked(next)
        startTransition(async () => {
          const result = await setWorkspaceAdminActive(userId, next)
          if (!result.ok) {
            setChecked(!next)
            toast.error(result.message ?? "Couldn't update administrator")
            return
          }
          toast.success(next ? "Administrator enabled" : "Administrator disabled")
        })
      }}
    />
  )
}
