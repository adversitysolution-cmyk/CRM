"use client"

import * as React from "react"
import { toast } from "sonner"
import { setLowStockEmail } from "@/actions/stock"
import { Switch } from "@/components/ui/switch"

export function LowStockEmailToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = React.useState(initial)
  const [pending, startTransition] = React.useTransition()
  function change(next: boolean) {
    setOn(next)
    startTransition(async () => {
      const result = await setLowStockEmail(next)
      if (!result.ok) {
        setOn(!next)
        toast.error(result.message ?? "Could not save")
        return
      }
      toast.success(next ? "You will be emailed too" : "Emails turned off")
    })
  }
  return (
    <label className="flex items-start gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs">
      <Switch checked={on} onCheckedChange={change} disabled={pending} aria-label="Also email owners and admins" />
      <span className="text-xs">
        <span className="block text-sm font-semibold text-foreground">Also email owners and admins</span>
        <span className="text-neutral-500">You always get a notification in the bell when something runs low or sells out. Turn this on to get an email as well.</span>
      </span>
    </label>
  )
}
