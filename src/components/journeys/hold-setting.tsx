"use client"

import * as React from "react"
import { toast } from "sonner"
import { setJourneyHoldSetting } from "@/actions/journeys"
import { Switch } from "@/components/ui/switch"

/** Whether this journey steps aside when a person gets in touch with one of its leads. */
export function HoldSetting({ journeyId, initial }: { journeyId: string; initial: boolean }) {
  const [on, setOn] = React.useState(initial)
  const [pending, startTransition] = React.useTransition()
  return (
    <label className="mt-3 flex max-w-xl items-start gap-3 rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] px-3.5 py-3">
      <Switch checked={on} disabled={pending} onCheckedChange={(next) => { setOn(next); startTransition(async () => { const result = await setJourneyHoldSetting(journeyId, next); if (!result.ok) { setOn(!next); toast.error(result.message ?? "Could not save") } else toast.success(next ? "This journey will pause when a person gets in touch" : "This journey will keep going whatever the team does") }) }} />
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-foreground">Pause when a person gets in touch</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-neutral-500">When a telecaller replies, emails or calls a lead, or the lead writes back, their automatic messages are put on hold so nothing lands on top of the conversation. The telecaller can resume them later. Turn off for a journey that should always run, such as after-sales care.</span>
      </span>
    </label>
  )
}
