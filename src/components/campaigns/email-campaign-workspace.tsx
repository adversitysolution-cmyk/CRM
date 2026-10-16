"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"
import { ArrowLeft, Check, Code2, Eye, Laptop, Loader2, Mail, Palette, Smartphone, Type, Users, Settings2, ClipboardCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CampaignSenderStep } from "@/components/campaigns/campaign-sender-step"
import { CampaignAudienceStep } from "@/components/campaigns/campaign-audience-step"
import { CampaignSubjectStep } from "@/components/campaigns/campaign-subject-step"
import { CampaignSettingsStep } from "@/components/campaigns/campaign-settings-step"
import { CampaignReviewStep } from "@/components/campaigns/campaign-review-step"
import type { CampaignSettings } from "@/lib/campaign-settings"
import { CampaignDesignStep } from "@/components/campaigns/campaign-design-step"
import { sendCampaignTestEmail } from "@/actions/campaign-setup"
import { type AudienceSelection } from "@/lib/campaign-audience-schema"
import { type EmailDesign, previewDocument } from "@/lib/campaign-design"
import { useEmailPreview } from "@/components/email/use-email-preview"

type Step = "sender" | "recipients" | "subject" | "design" | "settings" | "review"
type Sender = { id: string; name: string; email: string; verified: boolean }
const steps: { id: Step; name: string; icon: typeof Mail }[] = [
  { id: "sender", name: "Sender", icon: Mail }, { id: "recipients", name: "Recipients", icon: Users },
  { id: "subject", name: "Subject", icon: Type }, { id: "design", name: "Design", icon: Palette },
  { id: "settings", name: "Settings", icon: Settings2 }, { id: "review", name: "Review & send", icon: ClipboardCheck },
]

export function EmailCampaignWorkspace({ campaignId, campaignName, senders, sources, initialSenderId, initialAudience, audienceSaved, initialSubject, initialPreviewText, initialDesign, designSaved, initialSettings, settingsSaved }: {
  campaignId: string; campaignName: string; senders: Sender[]; sources: { id: string; name: string }[];
  initialSenderId: string | null; initialAudience: AudienceSelection; audienceSaved: boolean;
  initialSubject: string; initialPreviewText: string; initialDesign: EmailDesign; designSaved: boolean; initialSettings: CampaignSettings; settingsSaved: boolean
}) {
  const [step, setStep] = React.useState<Step>("sender")
  const [sender, setSender] = React.useState<Sender | null>(senders.find((item) => item.id === initialSenderId) ?? null)
  const [selectedAudience, setSelectedAudience] = React.useState(initialAudience)
  const [saved, setSaved] = React.useState({ sender: !!initialSenderId, recipients: audienceSaved, subject: !!initialSubject, design: designSaved, settings: settingsSaved })
  const [subject, setSubject] = React.useState(initialSubject)
  const [previewText, setPreviewText] = React.useState(initialPreviewText)
  const [design, setDesign] = React.useState(initialDesign)
  const [settings, setSettings] = React.useState(initialSettings)
  const [view, setView] = React.useState<"phone" | "desktop">("phone")
  const [testTo, setTestTo] = React.useState("")
  const [testPending, startTest] = React.useTransition()
  const preview = useEmailPreview(design)
  const liveHtml = preview.html
  function sendTest() {
    startTest(async () => {
      const result = await sendCampaignTestEmail(campaignId, testTo)
      if (result.ok) toast.success(`Test email sent to ${testTo}`)
      else toast.error(result.message ?? "Could not send test email")
    })
  }
  return <div className="mx-auto max-w-[1480px] space-y-5 pb-14">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE5F7] pb-5"><div><Link href="/dashboard/campaigns" className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-foreground"><ArrowLeft className="size-3.5" />Campaigns</Link><div className="mt-2 flex flex-wrap items-center gap-3"><h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{campaignName}</h1><span className="rounded-full border border-[#DCE3F5] bg-[#ECF1FF] px-2.5 py-1 text-[11px] font-semibold text-neutral-700">Draft</span></div><p className="mt-1 text-xs text-neutral-500">Email campaign setup</p></div><div className="rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs text-neutral-600">{Object.values(saved).filter(Boolean).length} of 5 sections saved</div></div>
    <div className="grid items-start gap-5 lg:grid-cols-[200px_minmax(0,1fr)] min-[1400px]:grid-cols-[220px_minmax(0,1fr)_minmax(280px,360px)]"><nav aria-label="Email campaign setup" className="rounded-2xl border border-[#DCE3F5] bg-white p-2 shadow-2xs lg:sticky lg:top-5"><div className="mb-2 px-3 pt-3 text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-500">Setup</div><div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-1">{steps.map(({ id, name, icon: Icon }) => <button key={id} type="button" onClick={() => setStep(id)} aria-current={step === id ? "step" : undefined} className={`flex items-center gap-2 rounded-xl px-3 py-3 text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-brand ${step === id ? "bg-brand text-white" : "text-neutral-600 hover:bg-[#ECF1FF] hover:text-foreground"}`}><Icon className="size-4 shrink-0" /><span className="flex-1">{name}</span>{id !== "review" && saved[id] && <Check className={`size-3.5 ${step === id ? "text-emerald-300" : "text-emerald-600"}`} />}</button>)}</div></nav>
      <main className="min-w-0 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs sm:p-7">{step === "sender" && <CampaignSenderStep campaignId={campaignId} initialSenders={senders} selectedSenderId={sender?.id ?? null} onSaved={(_id, item) => { setSender(item); setSaved((current) => ({ ...current, sender: true })) }} />}{step === "recipients" && <CampaignAudienceStep campaignId={campaignId} sources={sources} initial={selectedAudience} onChange={(selection) => { setSelectedAudience(selection); setSaved((current) => ({ ...current, recipients: false })) }} onSaved={(selection) => { setSelectedAudience(selection); setSaved((current) => ({ ...current, recipients: true })) }} />}{step === "subject" && <CampaignSubjectStep campaignId={campaignId} initialSubject={subject} initialPreviewText={previewText} onChange={(nextSubject, nextPreview) => { setSubject(nextSubject); setPreviewText(nextPreview); setSaved((current) => ({ ...current, subject: false })) }} onSaved={() => setSaved((current) => ({ ...current, subject: true }))} />}{step === "design" && <CampaignDesignStep campaignId={campaignId} initial={design} onChange={(next) => { setDesign(next); setSaved((current) => ({ ...current, design: false })) }} onSaved={() => setSaved((current) => ({ ...current, design: true }))} />}{step === "settings" && <CampaignSettingsStep campaignId={campaignId} initial={settings} onChange={(next) => { setSettings(next); setSaved((current) => ({ ...current, settings: false })) }} onSaved={() => setSaved((current) => ({ ...current, settings: true }))} />}{step === "review" && <CampaignReviewStep campaignId={campaignId} saved={saved} audience={selectedAudience} sender={sender?.email ?? ""} subject={subject} />}</main>
      <aside className="space-y-4 lg:col-start-2 min-[1400px]:col-auto min-[1400px]:sticky min-[1400px]:top-5"><div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs"><div className="flex items-center justify-between border-b border-[#E9EEFC] px-4 py-3"><div className="flex items-center gap-2 text-xs font-bold text-neutral-800"><Eye className="size-4" />Live preview</div>{step !== "subject" && <div className="flex gap-1 rounded-lg bg-[#ECF1FF] p-1"><button type="button" aria-label="Phone preview" aria-pressed={view === "phone"} onClick={() => setView("phone")} className={`rounded-md p-1.5 ${view === "phone" ? "bg-white text-foreground shadow-sm" : "text-neutral-500"}`}><Smartphone className="size-3.5" /></button><button type="button" aria-label="Desktop preview" aria-pressed={view === "desktop"} onClick={() => setView("desktop")} className={`rounded-md p-1.5 ${view === "desktop" ? "bg-white text-foreground shadow-sm" : "text-neutral-500"}`}><Laptop className="size-3.5" /></button></div>}</div>{step === "subject" ? <div className="bg-[#F5F7FD] p-4"><div className="mx-auto max-w-[280px] overflow-hidden rounded-[34px] border-[6px] border-neutral-800 bg-white shadow-lg"><div className="mx-auto mt-2 h-2 w-20 rounded-full bg-brand-700" /><div className="px-4 pb-6 pt-4"><div className="border-b border-neutral-200 pb-3 text-center text-sm font-bold text-foreground">Inbox</div><div className="border-b border-neutral-100 py-4"><div className="flex justify-between text-xs font-bold text-foreground"><span className="truncate">{sender?.name ?? "Your sender"}</span><span>9:41</span></div><p className="mt-1 truncate text-xs font-semibold text-foreground">{subject || "Your subject line"}</p><p className="mt-1 truncate text-xs text-neutral-500">{previewText || "Your preview text appears here"}</p></div>{[1,2,3].map((item) => <div key={item} className="space-y-2 border-b border-neutral-100 py-4 opacity-30"><div className="h-2 w-28 rounded-full bg-neutral-300" /><div className="h-2 w-full rounded-full bg-neutral-200" /><div className="h-2 w-36 rounded-full bg-neutral-200" /></div>)}</div></div></div> : <div className="bg-[#F3F6FF] p-3"><div className={`mx-auto overflow-hidden rounded-xl border border-[#E1DDD5] bg-white shadow-sm ${view === "phone" ? "max-w-[300px]" : "w-full"}`}><div className="border-b border-[#E5EBFA] px-3 py-2 text-[10px] text-neutral-500"><p><span className="font-semibold text-neutral-700">From:</span> {sender?.name ?? "Your sender"}</p><p className="mt-1 truncate"><span className="font-semibold text-neutral-700">Subject:</span> {subject || "Your subject"}</p></div><iframe title={`${view} email preview`} sandbox="" srcDoc={previewDocument(liveHtml || '<p style="font:14px Arial,sans-serif;color:#777;text-align:center;padding:80px 12px">Your email design will appear here as you build it.</p>', design.mode)} className="h-[430px] w-full bg-white" /></div></div>}<p className="px-4 pb-4 pt-3 text-[11px] leading-relaxed text-neutral-500">Preview is approximate. Email apps can render messages differently.</p></div>
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs"><div className="flex items-center gap-2 text-xs font-bold text-neutral-800"><Code2 className="size-4" />Send a test</div><p className="mt-1 text-[11px] text-neutral-500">Check the saved message in a real inbox. Tests do not affect campaign results.</p><div className="mt-3 flex gap-2"><Input type="email" aria-label="Test email address" value={testTo} onChange={(event) => setTestTo(event.target.value)} placeholder="you@example.com" className="min-w-0 flex-1 rounded-xl text-xs" /><Button type="button" onClick={sendTest} disabled={testPending || !testTo || !saved.sender || !saved.subject || !saved.design} className="rounded-xl bg-brand px-3 text-white hover:bg-brand-700">{testPending ? <Loader2 className="size-4 animate-spin" /> : "Send"}</Button></div>{(!saved.sender || !saved.subject || !saved.design) && <p className="mt-2 text-[11px] text-neutral-500">Save a verified sender, subject, and design to send a test.</p>}</div></aside></div>
  </div>
}
