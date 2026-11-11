"use client"

import * as React from "react"
import { toast } from "sonner"
import { AlertTriangle, ArrowLeft, Loader2, Rocket } from "lucide-react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { AudiencePicker, type AudienceApi, type AudiencePreview } from "@/components/audience/audience-picker"
import { emptyAudience, type AudienceSelection } from "@/lib/campaign-audience-schema"
import { useSetupPrompt } from "@/components/setup/setup-prompt"
import { addLeadsToJourney, getJourneyLeads, launchJourney, previewJourneyAudience, searchJourneyLeads } from "@/actions/journey-launch"

export function LaunchSheet({ open, onOpenChange, mode, automatic, journeyId, sources, emails, smtpReady, cronReady, onDone }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "launch" | "add"
  /** The journey starts by itself (new lead, form, stage) rather than from chosen leads. */
  automatic: boolean
  journeyId: string
  sources: { id: string; name: string }[]
  emails: string[]
  smtpReady: boolean
  cronReady: boolean
  onDone: () => void
}) {
  const [step, setStep] = React.useState<"audience" | "review">("audience")
  const [selection, setSelection] = React.useState<AudienceSelection>(emptyAudience)
  const [preview, setPreview] = React.useState<AudiencePreview | null>(null)
  const [confirmed, setConfirmed] = React.useState(false)
  // Automatic journeys can go live with nobody in them; existing leads are optional.
  const [includeExisting, setIncludeExisting] = React.useState(false)
  const withLeads = !automatic || mode === "add" || includeExisting
  const [pending, startTransition] = React.useTransition()
  const { prompt, dialog: setupDialog } = useSetupPrompt()
  const api = React.useMemo<AudienceApi>(() => ({
    preview: (value) => previewJourneyAudience(journeyId, value) as ReturnType<AudienceApi["preview"]>,
    search: (query) => searchJourneyLeads(journeyId, query),
    getLeads: (ids) => getJourneyLeads(journeyId, ids),
  }), [journeyId])
  const launching = mode === "launch"

  function submit() {
    startTransition(async () => {
      const result = launching ? await launchJourney(journeyId, withLeads ? selection : null) : await addLeadsToJourney(journeyId, selection)
      if (result.ok && result.data) {
        const { enrolled, skippedNoEmail, alreadyEnrolled } = result.data
        const extras = [skippedNoEmail ? `${skippedNoEmail} without an email` : "", alreadyEnrolled ? `${alreadyEnrolled} already in the journey` : ""].filter(Boolean).join(", ")
        toast.success(!withLeads ? "The journey is live. Leads enter automatically." : `${enrolled} lead${enrolled === 1 ? "" : "s"} added${launching ? " and the journey is live" : ""}${extras ? ` (skipped ${extras})` : ""}`)
        onOpenChange(false)
        setStep("audience"); setConfirmed(false)
        onDone()
      } else if (!result.ok && result.setup) {
        onOpenChange(false)
        prompt(result.setup)
      } else if (!result.ok) {
        toast.error(result.message ?? "Could not complete this")
        if (launching && result.message?.includes("is live")) { onOpenChange(false); onDone() }
      }
    })
  }

  return <>{setupDialog}<Sheet open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) { setStep("audience"); setConfirmed(false) } }}>
    <SheetContent side="right" className="gap-0 overflow-y-auto border-[#DCE3F5] bg-[#FFFFFF] p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-3xl">
      <SheetHeader className="border-b border-[#DDE5F7] p-5">
        <SheetTitle className="text-lg font-bold text-foreground">{launching ? "Launch journey" : "Add leads"}</SheetTitle>
        <SheetDescription>{step === "audience" ? (automatic && launching ? "Step 1 of 2 · This journey starts by itself. Optionally add leads you already have." : "Step 1 of 2 · Choose which leads enter this journey.") : "Step 2 of 2 · Review and confirm."}</SheetDescription>
      </SheetHeader>
      <div className="space-y-6 p-5">
        <div className={step === "audience" ? "space-y-6" : "hidden"}>
          {automatic && launching && <div className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-4"><p className="text-sm text-neutral-700">Once live, leads join <strong>automatically</strong> when this journey’s trigger happens. Nobody has to be added by hand.</p>
            <label className="flex cursor-pointer items-start gap-3 text-sm text-neutral-700"><Checkbox checked={includeExisting} onCheckedChange={(value) => setIncludeExisting(value === true)} className="mt-0.5" /><span>Also start with leads I already have</span></label>
            {!includeExisting && <Button type="button" onClick={() => setStep("review")} className="rounded-xl bg-brand text-white hover:bg-brand-700">Continue without existing leads</Button>}</div>}
          <div className={automatic && launching && !includeExisting ? "hidden" : "space-y-6"}><div><h3 className="text-base font-bold text-foreground">Who should enter?</h3><p className="mt-1 text-sm text-neutral-600">Leads start at the first step right away. Unsubscribed addresses are excluded.</p></div>
          <AudiencePicker api={api} sources={sources} initial={emptyAudience} onChange={setSelection} onPreview={setPreview}
            footer={({ preview: current, previewing }) => {
              return <div className="flex justify-end border-t border-[#DDE5F7] pt-5"><Button type="button" disabled={previewing || !current || current.eligible === 0} onClick={() => setStep("review")} className="rounded-xl bg-brand text-white hover:bg-brand-700">Continue{current ? ` with ${current.eligible.toLocaleString()} lead${current.eligible === 1 ? "" : "s"}` : ""}</Button></div>
            }} />
          </div>
        </div>
        {step === "review" && <div className="space-y-5">
          <button type="button" onClick={() => setStep("audience")} className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-foreground"><ArrowLeft className="size-3.5" />Change leads</button>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#F5F8FF] p-4"><span className="block text-2xl font-bold tabular-nums text-foreground">{withLeads ? (preview?.eligible ?? 0).toLocaleString() : "Auto"}</span><span className="text-xs text-neutral-500">{withLeads ? "leads will enter" : "leads join as the trigger fires"}</span></div>
            <div className="rounded-xl bg-[#F5F8FF] p-4"><span className="block text-2xl font-bold tabular-nums text-foreground">{emails.length}</span><span className="text-xs text-neutral-500">email{emails.length === 1 ? "" : "s"} in this journey</span></div>
            <div className="rounded-xl bg-[#F5F8FF] p-4"><span className="block text-2xl font-bold tabular-nums text-foreground">{preview?.suppressed ?? 0}</span><span className="text-xs text-neutral-500">excluded (unsubscribed)</span></div>
          </div>
          {emails.length > 0 && <div className="rounded-xl border border-[#DCE3F5] bg-white p-4"><h4 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Emails</h4><ol className="mt-2 list-decimal space-y-1 pl-4 text-sm text-neutral-800">{emails.map((subject, index) => <li key={index}>{subject || "(no subject)"}</li>)}</ol></div>}
          {!smtpReady && <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><AlertTriangle className="mt-0.5 size-4 shrink-0" />Email sending (SMTP) is not configured on this server, so emails will fail until it is set up.</p>}
          {!cronReady && <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><AlertTriangle className="mt-0.5 size-4 shrink-0" />The scheduler secret (CRON_SECRET) is not set, so journeys will not run automatically.</p>}
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#DCE3F5] bg-white p-4 text-sm text-neutral-700"><Checkbox checked={confirmed} onCheckedChange={(value) => setConfirmed(value === true)} className="mt-0.5" /><span>I confirm I have permission to email these contacts. Leads who click, call back, book a meeting, or reach a closed stage stop receiving journey emails.</span></label>
          <div className="flex justify-end gap-2 border-t border-[#DDE5F7] pt-5"><Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button><Button type="button" disabled={!confirmed || pending || (withLeads && !preview?.eligible)} onClick={submit} className="rounded-xl bg-brand text-white hover:bg-brand-700">{pending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Rocket className="mr-2 size-4" />}{launching ? "Launch journey" : "Add leads"}</Button></div>
        </div>}
      </div>
    </SheetContent>
  </Sheet></>
}
