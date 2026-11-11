"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CalendarClock, Check, Loader2, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { previewCampaignAudience } from "@/actions/campaign-setup"
import { launchEmailCampaign } from "@/actions/campaign-launch"
import { localDateTimeInput } from "@/lib/campaign-settings"
import type { AudienceSelection } from "@/lib/campaign-audience-schema"

export function CampaignReviewStep({ campaignId, saved, audience, sender, subject }: {
  campaignId: string; saved: { sender: boolean; recipients: boolean; subject: boolean; design: boolean; settings: boolean };
  audience: AudienceSelection; sender: string; subject: string
}) {
  const router = useRouter()
  const [count, setCount] = React.useState<number | null>(null)
  const [date, setDate] = React.useState("")
  const [choice, setChoice] = React.useState<"now" | "later" | null>(null)
  const [pending, startTransition] = React.useTransition()
  const ready = Object.values(saved).every(Boolean) && count !== null && count > 0
  React.useEffect(() => {
    let active = true
    previewCampaignAudience(campaignId, audience).then((result) => {
      if (active) setCount(result.ok ? result.data.eligible : 0)
    }).catch(() => { if (active) setCount(0) })
    return () => { active = false }
  }, [campaignId, audience])
  function submit() {
    if (!choice) return
    let scheduledIso: string | undefined
    if (choice === "later") {
      if (!date || Number.isNaN(new Date(date).getTime()) || new Date(date) <= new Date()) return toast.error("Choose a future date and time")
      scheduledIso = new Date(date).toISOString()
    }
    startTransition(async () => {
      const result = await launchEmailCampaign(campaignId, scheduledIso)
      if (result.ok) { toast.success(choice === "now" ? "Campaign started" : "Campaign scheduled"); setChoice(null); router.replace(`/dashboard/campaigns/${campaignId}?view=${Date.now()}`) }
      else toast.error(result.message ?? "Could not start campaign")
    })
  }
  return <div className="space-y-6"><div><h2 className="text-xl font-bold text-foreground">Review and send</h2><p className="mt-1 text-sm text-neutral-600">Check the saved sections and eligible recipient count before this email leaves LeadHub.</p></div>
    <div className="overflow-hidden rounded-2xl border border-[#DCE3F5]">{[
      ["Verified sender", sender || "Not selected", saved.sender], ["Recipients", count === null ? "Calculating…" : `${count.toLocaleString()} eligible email${count === 1 ? "" : "s"}`, saved.recipients],
      ["Subject", subject || "Not written", saved.subject], ["Design", saved.design ? "Saved" : "Not saved", saved.design], ["Additional settings", saved.settings ? "Saved" : "Not saved", saved.settings],
    ].map(([label, value, done]) => <div key={String(label)} className="flex items-center gap-3 border-b border-[#E6ECFB] px-4 py-3.5 last:border-0"><span className={`flex size-6 items-center justify-center rounded-full text-xs ${done ? "bg-emerald-50 text-emerald-700" : "bg-[#F3F1EC] text-neutral-400"}`}>{done ? <Check className="size-3.5" /> : "·"}</span><span className="w-36 shrink-0 text-xs font-semibold text-neutral-700">{label}</span><span className="min-w-0 truncate text-xs text-neutral-600">{value}</span></div>)}</div>
    <div className="rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-5"><p className="text-sm font-semibold text-foreground">Ready to deliver?</p><p className="mt-1 text-xs leading-relaxed text-neutral-600">Recipients are frozen when you confirm. Every email includes an unsubscribe link. The report counts mail-server acceptance, opens, clicks, and unsubscribes as they arrive.</p><div className="mt-4 flex flex-wrap gap-2"><Button type="button" disabled={!ready} onClick={() => setChoice("now")} className="rounded-xl bg-brand text-white hover:bg-brand-700"><Send className="mr-2 size-4" />Send now</Button><Button type="button" disabled={!ready} variant="outline" onClick={() => setChoice("later")} className="rounded-xl"><CalendarClock className="mr-2 size-4" />Schedule</Button></div>{!ready && <p className="mt-3 text-xs text-neutral-500">Save every section and select at least one eligible recipient to continue.</p>}</div>
    <Dialog open={!!choice} onOpenChange={(open) => { if (!open && !pending) setChoice(null) }}><DialogContent className="border-[#DCE3F5] sm:max-w-md"><DialogHeader><DialogTitle>{choice === "now" ? "Send this campaign?" : "Schedule this campaign"}</DialogTitle><DialogDescription>{count?.toLocaleString() ?? ""} eligible recipients will be included. This action freezes the recipient list.</DialogDescription></DialogHeader>{choice === "later" && <div className="space-y-2 py-2"><Label htmlFor="schedule-at">Date and time</Label><Input id="schedule-at" type="datetime-local" value={date} min={localDateTimeInput(new Date(Date.now() + 60_000))} onChange={(event) => setDate(event.target.value)} /><p className="text-xs text-neutral-500">Time is interpreted in your browser&apos;s local time.</p></div>}<DialogFooter><Button type="button" variant="outline" onClick={() => setChoice(null)} disabled={pending}>Cancel</Button><Button type="button" onClick={submit} disabled={pending} className="bg-brand text-white hover:bg-brand-700">{pending && <Loader2 className="mr-2 size-4 animate-spin" />}{choice === "now" ? "Confirm send" : "Confirm schedule"}</Button></DialogFooter></DialogContent></Dialog>
  </div>
}
