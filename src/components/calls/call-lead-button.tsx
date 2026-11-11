"use client"

import * as React from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { placeCallForLead } from "@/actions/calls"
import { Phone, Loader2 } from "lucide-react"

/** True on a phone or tablet, where a tel: link opens the dialer. On a computer it would open nothing. */
function canDial(): boolean {
  if (typeof navigator === "undefined") return false
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))
}

/**
 * The lead's number is never in the page. Pressing the button asks the server, which checks the lead is yours, writes the call on the lead's
 * timeline and hands back the number for this one call. On a phone the dialer opens and the call goes out from the SIM in that phone. When you
 * come back to this page, a prompt reminds you to log how it went.
 */
export function CallLeadButton({ leadId, hasPhone, simNumber }: { leadId: string; hasPhone: boolean; simNumber?: string | null }) {
  const [pending, startTransition] = React.useTransition()
  const [dialed, setDialed] = React.useState(false)

  React.useEffect(() => {
    if (!dialed) return
    const back = () => {
      if (document.visibilityState !== "visible") return
      setDialed(false)
      document.getElementById("log-call")?.scrollIntoView({ behavior: "smooth", block: "start" })
      toast.message("How did the call go?", { description: "Log it below so the next step is not forgotten." })
    }
    document.addEventListener("visibilitychange", back)
    return () => document.removeEventListener("visibilitychange", back)
  }, [dialed])

  return (
    <div className="space-y-1.5">
      <Button
        type="button"
        disabled={pending || !hasPhone}
        onClick={() => {
          if (!canDial()) return void toast.message("Open this lead on your phone to call", { description: "The call goes out from the SIM in your phone." })
          startTransition(async () => {
            const result = await placeCallForLead(leadId)
            if (!result.ok) return void toast.error(result.message ?? "Couldn't start the call")
            if (result.data?.dial) {
              setDialed(true)
              window.location.href = result.data.dial
              return
            }
            toast.success("Call started")
          })
        }}
        className="h-10 w-full rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-brand"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Phone className="size-3.5" />}
        {hasPhone ? "Call lead" : "No phone on file"}
      </Button>
      {simNumber !== undefined && <p className="text-center text-[10px] text-neutral-500">{simNumber ? `Goes out from your SIM ${simNumber}` : "Your manager has not recorded your SIM yet"}</p>}
    </div>
  )
}
