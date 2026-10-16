"use client"

import * as React from "react"
import { toast } from "sonner"
import { AlertTriangle, Loader2, Send } from "lucide-react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useRouter } from "next/navigation"
import { SenderManager } from "@/components/campaigns/sender-manager"
import { EmailDesignEditor } from "@/components/campaigns/email-design-editor"
import { emptyDesign, type EmailDesign } from "@/lib/campaign-design"
import { EmailPreview } from "@/components/email/email-preview"
import { designHtml, extractLinks } from "@/lib/journeys/email-links"
import type { EmailConfig } from "@/lib/journeys/graph"
import { sendJourneyTestEmail } from "@/actions/journeys"

export type JourneySender = { id: string; name: string; email: string }
export type ManageableSender = JourneySender & { verified: boolean }

export function EmailStepSheet({ open, onOpenChange, journeyId, config, senders, allSenders, startsOnForm, onChange, onSave, saving = false, unsaved = false }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  journeyId: string
  config: Record<string, unknown>
  senders: JourneySender[]
  allSenders: ManageableSender[]
  startsOnForm: boolean
  onChange: (config: Record<string, unknown>) => void
  onSave?: () => void
  saving?: boolean
  unsaved?: boolean
}) {
  const email = config as EmailConfig
  const design = email.design ?? emptyDesign
  // A journey that starts when someone submits a form is almost always a thank-you, which must also reach people who have not agreed to promotions yet.
  const purpose = email.purpose ?? (startsOnForm ? "response" : "marketing")
  const clickMode = email.clickMode ?? "main"
  const links = email.links ?? []
  const router = useRouter()
  React.useEffect(() => {
    // Store the sensible default, so what is shown here is what actually gets sent.
    if (open && startsOnForm && email.purpose === undefined) onChange({ ...config, purpose: "response" })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, startsOnForm, email.purpose])
  const [managing, setManaging] = React.useState(false)
  const [testTo, setTestTo] = React.useState("")
  const [testing, startTest] = React.useTransition()

  // Keeps the link list and the chosen main link in step with the design.
  function setDesign(next: EmailDesign) {
    const nextLinks = extractLinks(designHtml(next))
    const mainLink = clickMode === "main" ? (email.mainLink && nextLinks.includes(email.mainLink) ? email.mainLink : nextLinks[0]) : email.mainLink
    onChange({ ...config, design: next, links: nextLinks, mainLink })
  }
  function sendTest() {
    startTest(async () => {
      const result = await sendJourneyTestEmail(journeyId, { senderId: email.senderId, subject: email.subject, design }, testTo)
      if (result.ok) toast.success(`Test email sent to ${testTo}`)
      else toast.error(result.message ?? "Could not send the test email")
    })
  }
  const canTest = !!email.senderId && !!email.subject && !!testTo

  return <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="right" className="gap-0 overflow-y-auto border-[#DCE3F5] bg-[#FFFFFF] p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-6xl">
      <SheetHeader className="border-b border-[#DDE5F7] p-5 pr-14">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <SheetTitle className="text-lg font-bold text-foreground">Email step</SheetTitle>
            <SheetDescription>{unsaved ? "You have changes that are not saved yet." : "All changes are saved."}</SheetDescription>
          </div>
          {onSave && <Button type="button" onClick={onSave} disabled={saving || !unsaved} className="h-10 rounded-xl bg-brand px-4 text-white hover:bg-brand-700">{saving ? <><Loader2 className="mr-1.5 size-4 animate-spin" />Saving…</> : "Save journey"}</Button>}
        </div>
      </SheetHeader>
      <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-7">
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-foreground">Sender</h3>
            {senders.length ? <Select value={email.senderId ?? ""} onValueChange={(senderId) => onChange({ ...config, senderId })}>
              <SelectTrigger className="h-10 w-full rounded-xl" aria-label="Sender"><SelectValue placeholder="Choose a verified sender" /></SelectTrigger>
              <SelectContent>{senders.map((sender) => <SelectItem key={sender.id} value={sender.id}>{sender.name} · {sender.email}</SelectItem>)}</SelectContent>
            </Select> : <p className="rounded-xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] p-4 text-xs text-neutral-600">No verified sender yet. Add one below and verify its mailbox with the emailed code.</p>}
            <button type="button" onClick={() => setManaging((value) => !value)} className="text-xs font-semibold text-neutral-700 underline underline-offset-2 hover:text-foreground">{managing ? "Hide sender setup" : "Add or verify a sender"}</button>
            {managing && <div className="rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-4"><SenderManager initialSenders={allSenders} selectedSenderId={email.senderId ?? null} chooseLabel="Use for this email" onChoose={async (sender) => { onChange({ ...config, senderId: sender.id }); router.refresh(); return true }} /></div>}
          </section>
          {startsOnForm && <section className="space-y-3">
            <h3 className="text-sm font-bold text-foreground">What kind of email is this?</h3>
            <div role="radiogroup" aria-label="Email purpose" className="space-y-2">
              <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${purpose === "marketing" ? "border-brand bg-[#F5F8FF]" : "border-[#DCE3F5] bg-white"}`}><input type="radio" name="purpose" checked={purpose === "marketing"} onChange={() => onChange({ ...config, purpose: "marketing" })} className="mt-1" /><span><span className="block text-sm font-semibold text-foreground">Marketing email</span><span className="mt-0.5 block text-xs text-neutral-500">Only sent to people who confirmed they want marketing emails. Leads who haven’t confirmed leave the journey.</span></span></label>
              <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${purpose === "response" ? "border-brand bg-[#F5F8FF]" : "border-[#DCE3F5] bg-white"}`}><input type="radio" name="purpose" checked={purpose === "response"} onChange={() => onChange({ ...config, purpose: "response" })} className="mt-1" /><span><span className="block text-sm font-semibold text-foreground">Reply to their form submission</span><span className="mt-0.5 block text-xs text-neutral-500">A thank-you or confirmation for what they just submitted. Also goes to people who haven’t confirmed marketing yet, but never to anyone who unsubscribed or bounced. Keep it a reply: no promotions.</span></span></label>
            </div>
            {purpose === "marketing" && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />Someone who only fills in a form has not agreed to promotional email yet, so this email would <strong className="mx-0.5">not be sent</strong> to them, and they would leave the journey. For a thank-you or confirmation, choose &ldquo;Reply to their form submission&rdquo;.</p>}
          </section>}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-foreground">Subject</h3>
            <div className="space-y-1.5"><Label htmlFor="journey-subject">Subject line</Label><Input id="journey-subject" value={email.subject ?? ""} maxLength={200} onChange={(e) => onChange({ ...config, subject: e.target.value })} placeholder="e.g. A quick hello from our team" className="h-10 rounded-xl" /></div>
            <div className="space-y-1.5"><Label htmlFor="journey-preview-text">Preview text <span className="font-normal text-neutral-500">(optional)</span></Label><Input id="journey-preview-text" value={email.previewText ?? ""} maxLength={150} onChange={(e) => onChange({ ...config, previewText: e.target.value })} className="h-10 rounded-xl" /></div>
          </section>
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-foreground">Design</h3>
            <EmailDesignEditor design={design} onChange={setDesign} />
          </section>
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">Link tracking <span className="ml-1 rounded-full bg-[#ECF1FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-600">Optional</span></h3>
              <p className="mt-1 text-xs leading-5 text-neutral-600">Every link in your email is tracked, so you can see who clicked. This choice only matters if a later step in your journey says <strong>Wait for click</strong>, for example &ldquo;if they do not click within 2 days, send a reminder&rdquo;. For a simple thank-you email you can leave it as it is.</p>
            </div>
            <div role="radiogroup" aria-label="Which clicks count" className="space-y-2">
              <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${clickMode === "main" ? "border-brand bg-[#F5F8FF]" : "border-[#DCE3F5] bg-white"}`}><input type="radio" name="clickMode" checked={clickMode === "main"} onChange={() => onChange({ ...config, clickMode: "main", mainLink: email.mainLink && links.includes(email.mainLink) ? email.mainLink : links[0] })} className="mt-1" /><span><span className="block text-sm font-semibold text-foreground">Only one link counts <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Recommended</span></span><span className="mt-0.5 block text-xs text-neutral-500">Choose the button or link you want people to click. Clicks on other links, such as automatic clicks by mail scanners, are ignored, so the result is more accurate.</span></span></label>
              <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${clickMode === "any" ? "border-brand bg-[#F5F8FF]" : "border-[#DCE3F5] bg-white"}`}><input type="radio" name="clickMode" checked={clickMode === "any"} onChange={() => onChange({ ...config, clickMode: "any" })} className="mt-1" /><span><span className="block text-sm font-semibold text-foreground">Any link counts</span><span className="mt-0.5 block text-xs text-neutral-500">A click on any link in the email counts as a click. The unsubscribe link never counts.</span></span></label>
            </div>
            {clickMode === "main" && (links.length ? <div className="space-y-1.5"><Label>Which link counts?</Label><Select value={email.mainLink && links.includes(email.mainLink) ? email.mainLink : ""} onValueChange={(mainLink) => onChange({ ...config, mainLink })}><SelectTrigger className="h-10 w-full rounded-xl" aria-label="Link that counts"><SelectValue placeholder="Choose the link that counts" /></SelectTrigger><SelectContent>{links.map((link) => <SelectItem key={link} value={link}><span className="block max-w-[28rem] truncate">{link}</span></SelectItem>)}</SelectContent></Select><p className="text-xs leading-5 text-neutral-500">This list is read from your email. To change where the button goes, edit the address after <code className="rounded bg-[#ECF1FF] px-1">href=</code> in the HTML above (or edit the button&rsquo;s link in the drag-and-drop editor). The list updates by itself.</p></div> : <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">Your email has no link yet. That is fine for a plain thank-you. To track clicks, add a button or link to the email.</p>)}
          </section>
          <section className="space-y-3 border-t border-[#DDE5F7] pt-5">
            <h3 className="text-sm font-bold text-foreground">Send a test</h3>
            <div className="flex gap-2"><Input type="email" aria-label="Test email address" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="you@example.com" className="h-10 min-w-0 flex-1 rounded-xl" /><Button type="button" onClick={sendTest} disabled={testing || !canTest} className="h-10 rounded-xl bg-brand text-white hover:bg-brand-700">{testing ? <Loader2 className="size-4 animate-spin" /> : <><Send className="mr-1.5 size-3.5" />Send test</>}</Button></div>
            <p className="text-xs text-neutral-500">Needs a sender and subject. The test shows your design; links in a test are not tracked.</p>
          </section>
        </div>
        <aside className="lg:sticky lg:top-4 lg:self-start"><EmailPreview design={design} from={senders.find((sender) => sender.id === email.senderId)?.name} subject={email.subject} /></aside>
      </div>
    </SheetContent>
  </Sheet>
}
