"use client"

import * as React from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { placeCallForLead } from "@/actions/calls"
import { Phone, Loader2 } from "lucide-react"

/**
 * Never sends the lead's raw phone number to the browser — this button
 * asks the server to dial through whatever telephony provider is
 * configured (src/lib/providers/telephony.ts). Until one is connected it
 * surfaces a clear "not configured yet" message instead of pretending to dial.
 */
export function CallLeadButton({ leadId, hasPhone }: { leadId: string; hasPhone: boolean }) {
  const [pending, startTransition] = React.useTransition()

  return (
    <Button
      type="button"
      disabled={pending || !hasPhone}
      onClick={() => {
        startTransition(async () => {
          const result = await placeCallForLead(leadId)
          if (result.ok) {
            toast.success("Call started")
          } else {
            toast.error(result.message ?? "Couldn't start the call")
          }
        })
      }}
      className="h-10 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold w-full"
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Phone className="size-3.5" />}
      {hasPhone ? "Call lead" : "No phone on file"}
    </Button>
  )
}
