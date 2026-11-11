"use client"

import * as React from "react"
import { toast } from "sonner"
import { CheckCircle2, CircleAlert } from "lucide-react"
import { SenderManager, type ManagedSender } from "@/components/campaigns/sender-manager"
import { sendSenderTestEmail } from "@/actions/campaign-setup"

/** What the owner needs to send email: the server can send, and at least one sender address is confirmed. */
export function EmailSetup({ included, serverReady, senders }: { included: boolean; serverReady: boolean; senders: ManagedSender[] }) {
  const verified = senders.filter((sender) => sender.verified).length
  async function test(sender: ManagedSender) {
    const result = await sendSenderTestEmail(sender.id)
    if (result.ok) toast.success("Test email sent to you. Check your inbox and spam folder.")
    else toast.error(result.message ?? "Could not send the test email")
    return false
  }
  const rows = [
    { done: included, label: "Email is part of your plan", fix: "Ask LeadHub to add email to your plan." },
    { done: serverReady, label: "LeadHub can send email for your workspace", fix: "Email sending is not switched on yet. Ask LeadHub support to enable it. You can still add and verify a sender meanwhile." },
    { done: verified > 0, label: "At least one sender address is verified", fix: "Add a sender below and confirm it with the code we email to it." },
  ]
  return (
    <div className="space-y-6">
      <ul className="space-y-2 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        {rows.map((row) => (
          <li key={row.label} className="flex items-start gap-3 text-sm">
            {row.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />}
            <div><p className="font-semibold text-foreground">{row.label}</p>{!row.done && <p className="text-xs text-neutral-600">{row.fix}</p>}</div>
          </li>
        ))}
      </ul>
      {included && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-foreground">Sender addresses</h2>
          <SenderManager initialSenders={senders} selectedSenderId={null} chooseLabel="Send me a test email" onChoose={test} />
          <p className="text-[11px] leading-snug text-neutral-500">For the best delivery, ask whoever manages your email domain to set up SPF and DKIM for it. Without them, some inboxes will put your emails in spam.</p>
        </section>
      )}
    </div>
  )
}
