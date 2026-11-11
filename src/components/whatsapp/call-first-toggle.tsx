"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Checkbox } from "@/components/ui/checkbox"
import { setCallBeforeWhatsApp } from "@/actions/whatsapp-settings"

export function CallFirstToggle({ initial }: { initial: boolean }) {
  const router = useRouter()
  const [on, setOn] = React.useState(initial)
  const [pending, startTransition] = React.useTransition()
  return (
    <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm text-neutral-800">
      <Checkbox checked={on} disabled={pending} onCheckedChange={(value) => {
        const next = value === true
        setOn(next)
        startTransition(async () => {
          const result = await setCallBeforeWhatsApp(next)
          if (!result.ok) { setOn(!next); return void toast.error(result.message ?? "Could not save") }
          toast.success(next ? "Team members must call first" : "Team members can start WhatsApp chats any time")
          router.refresh()
        })
      }} className="mt-0.5" />
      <span>Make my team call first. A lead can be messaged on WhatsApp only after a call has reached them. If a customer writes first, anyone can reply straight away.</span>
    </label>
  )
}
