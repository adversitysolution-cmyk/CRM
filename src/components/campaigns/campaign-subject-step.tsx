"use client"

import * as React from "react"
import { toast } from "sonner"
import { Check, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { saveCampaignSubject } from "@/actions/campaign-setup"

export function CampaignSubjectStep({ campaignId, initialSubject, initialPreviewText, onChange, onSaved }: {
  campaignId: string; initialSubject: string; initialPreviewText: string;
  onChange: (subject: string, previewText: string) => void; onSaved: () => void
}) {
  const [subject, setSubject] = React.useState(initialSubject)
  const [previewText, setPreviewText] = React.useState(initialPreviewText)
  const [pending, startTransition] = React.useTransition()
  function save() {
    startTransition(async () => {
      const result = await saveCampaignSubject(campaignId, { subject, previewText })
      if (result.ok) { onSaved(); toast.success("Subject saved") }
      else toast.error(result.message ?? "Could not save subject")
    })
  }
  return <div className="space-y-6"><div><h2 className="text-xl font-bold text-foreground">Make a strong first impression</h2><p className="mt-1 text-sm text-neutral-600">Your subject and preview text appear together in most inboxes. Check the live phone preview as you write.</p></div><div className="space-y-2"><Label htmlFor="email-subject">Subject line <span className="text-red-600">*</span></Label><Input id="email-subject" value={subject} maxLength={200} onChange={(event) => { setSubject(event.target.value); onChange(event.target.value, previewText) }} placeholder="Your Diwali offer is here" className="h-11 rounded-xl border-[#C7D1EE] bg-white text-sm" /><p className="text-right text-[11px] tabular-nums text-neutral-500">{subject.length}/200</p></div><div className="space-y-2"><Label htmlFor="email-preview-text">Preview text <span className="font-normal text-neutral-500">(optional)</span></Label><Textarea id="email-preview-text" value={previewText} maxLength={250} onChange={(event) => { setPreviewText(event.target.value); onChange(subject, event.target.value) }} placeholder="A short line that adds context to the subject" className="min-h-24 rounded-xl border-[#C7D1EE] bg-white text-sm" /><p className="text-right text-[11px] tabular-nums text-neutral-500">{previewText.length}/250</p></div><p className="rounded-xl bg-[#F5F8FF] p-3 text-xs leading-relaxed text-neutral-600">Tip: Keep the subject clear on its own. Inbox apps may shorten both lines on smaller screens.</p><div className="flex justify-end border-t border-[#DDE5F7] pt-5"><Button type="button" onClick={save} disabled={pending || !subject.trim()} className="rounded-xl bg-brand text-white hover:bg-brand-700">{pending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Check className="mr-2 size-4" />}Save subject</Button></div></div>
}
