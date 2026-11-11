"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { SenderManager, type ManagedSender } from "@/components/campaigns/sender-manager"
import { selectCampaignSender } from "@/actions/campaign-setup"

export function CampaignSenderStep({ campaignId, initialSenders, selectedSenderId, onSaved }: {
  campaignId: string; initialSenders: ManagedSender[]; selectedSenderId: string | null; onSaved: (id: string, sender: ManagedSender) => void
}) {
  const router = useRouter()
  async function choose(sender: ManagedSender) {
    const result = await selectCampaignSender(campaignId, sender.id)
    if (result.ok) { onSaved(sender.id, sender); toast.success("Sender saved"); router.refresh(); return true }
    toast.error(result.message ?? "Could not save sender")
    return false
  }
  return <div className="space-y-6">
    <div><h2 className="text-xl font-bold text-foreground">Who is sending this email?</h2><p className="mt-1 text-sm text-neutral-600">Choose a verified sender. Recipients will see this name and address in their inbox.</p></div>
    <SenderManager initialSenders={initialSenders} selectedSenderId={selectedSenderId} onChoose={choose} />
    <p className="text-xs leading-relaxed text-neutral-500">Mailbox verification confirms access to the address. The sending service must also be authorised to send from its domain before a campaign can go out.</p>
  </div>
}
