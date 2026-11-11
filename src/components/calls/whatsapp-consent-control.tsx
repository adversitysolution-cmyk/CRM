"use client"

import * as React from "react"
import { toast } from "sonner"
import { recordWhatsAppOptOut, restoreWhatsAppOptIn } from "@/actions/whatsapp-consent"

/** Beside the WhatsApp permission line on a lead: record a "no more messages" said by phone, or turn WhatsApp back on once they ask for it. */
export function WhatsAppConsentControl({ leadId, optedOut, canRestore }: { leadId: string; optedOut: boolean; canRestore: boolean }) {
  const [pending, start] = React.useTransition()
  if (optedOut && !canRestore) return null
  const label = optedOut ? "They asked to hear from us again" : "They asked us to stop WhatsApp"
  function run() {
    if (optedOut && !window.confirm("Turn WhatsApp messages back on for this person? Only do this if they asked you to.")) return
    if (!optedOut && !window.confirm("Record that this person does not want WhatsApp messages? Offers and automatic messages will stop.")) return
    start(async () => {
      const result = optedOut ? await restoreWhatsAppOptIn(leadId) : await recordWhatsAppOptOut(leadId)
      if (!result.ok) toast.error(result.message ?? "Could not save")
      else toast.success(optedOut ? "WhatsApp is allowed again" : "Recorded. They will not get WhatsApp messages")
    })
  }
  return <button type="button" disabled={pending} onClick={run} className="mt-3 text-[11px] font-semibold text-neutral-600 underline underline-offset-2 hover:text-foreground disabled:opacity-50">{label}</button>
}
