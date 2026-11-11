"use client"

import { useSetupPrompt } from "@/components/setup/setup-prompt"
import * as React from "react"
import { useRouter } from "next/navigation"
import { CalendarClock, CheckCircle2, CircleAlert, Loader2, Send } from "lucide-react"
import { toast } from "sonner"
import { launchWhatsAppCampaign, previewWhatsAppCampaign } from "@/actions/whatsapp-campaigns"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { SKIP_LABEL, emptyWhatsAppAudience, type SkipReason, type WhatsAppAudience } from "@/lib/whatsapp/campaign-rules"
import { CATEGORY_HELP, TEMPLATE_LANGUAGES, renderBody, type TemplateCategory, type TemplateContent } from "@/lib/whatsapp/templates"
import type { Preview } from "@/lib/whatsapp/campaign-service"

type TemplateOption = { id: string; name: string; language: string; category: TemplateCategory; content: TemplateContent }

const inr = (value: number) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

export function CampaignComposer({ templates, sources, stages, timezone }: { templates: TemplateOption[]; sources: { id: string; name: string }[]; stages: { id: string; name: string; pipeline: string }[]; timezone: string }) {
  const router = useRouter()
  const { prompt, dialog: setupDialog } = useSetupPrompt()
  const [name, setName] = React.useState("")
  const [templateId, setTemplateId] = React.useState(templates[0]?.id ?? "")
  const [values, setValues] = React.useState<Record<string, string>>({})
  const [audience, setAudience] = React.useState<WhatsAppAudience>(emptyWhatsAppAudience)
  const [when, setWhen] = React.useState<"NOW" | "LATER">("NOW")
  const [at, setAt] = React.useState("")
  const [preview, setPreview] = React.useState<Preview | null>(null)
  const [previewing, setPreviewing] = React.useState(false)
  const [problem, setProblem] = React.useState<string | null>(null)
  const [confirming, setConfirming] = React.useState(false)
  const [pending, startTransition] = React.useTransition()

  const template = templates.find((item) => item.id === templateId)
  const typed = template?.content.variables.filter((variable) => variable.source === "NONE") ?? []
  const key = JSON.stringify({ templateId, audience })

  React.useEffect(() => {
    if (!templateId) return
    let active = true
    setPreviewing(true)
    const handle = setTimeout(async () => {
      const result = await previewWhatsAppCampaign({ templateId, audience })
      if (!active) return
      setPreviewing(false)
      if (result.ok && result.data) { setPreview(result.data); setProblem(null) }
      else { setPreview(null); setProblem(result.ok ? "No answer" : (result.message ?? "Could not work out the audience")) }
    }, 450)
    return () => { active = false; clearTimeout(handle) }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  const missingTyped = typed.find((variable) => !(values[String(variable.index)] ?? "").trim())
  const scheduleTime = when === "LATER" && at ? new Date(at) : null
  const scheduleBad = when === "LATER" && (!scheduleTime || scheduleTime.getTime() < Date.now() + 60_000)
  const canLaunch = Boolean(name.trim().length >= 2 && template && preview?.check.ok && !missingTyped && !scheduleBad && !previewing)

  function launch() {
    startTransition(async () => {
      const result = await launchWhatsAppCampaign({ name, templateId, audience, values, scheduledAt: when === "LATER" && scheduleTime ? scheduleTime.toISOString() : null })
      if (!result.ok && result.setup) { setConfirming(false); return prompt(result.setup) }
      if (!result.ok) { setConfirming(false); return void toast.error(result.message ?? "Could not start the campaign") }
      toast.success(when === "LATER" ? "Campaign scheduled" : "Campaign started")
      router.push(`/dashboard/whatsapp/campaigns/${result.data?.id}`)
      router.refresh()
    })
  }
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id])
  const language = template ? (TEMPLATE_LANGUAGES.find((item) => item.code === template.language)?.label ?? template.language) : ""
  const sampleValues = template ? Object.fromEntries(template.content.variables.map((variable) => [variable.index, variable.source === "NONE" ? (values[String(variable.index)] || variable.example || `{{${variable.index}}}`) : variable.example || (variable.source === "FIRST_NAME" ? "Asha" : "Your company")])) : {}

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      {setupDialog}
      <div className="space-y-5">
        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold">1. Name it</h2>
          <Input aria-label="Campaign name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="For example: Diwali offer, October" className="h-10 rounded-xl border-[#C7D1EE]" />
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold">2. Choose the message</h2>
          <select aria-label="Template" value={templateId} onChange={(event) => { setTemplateId(event.target.value); setValues({}) }} className="h-10 w-full rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm">
            {templates.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.language} · {CATEGORY_HELP[item.category].label}</option>)}
          </select>
          {template && (
            <>
              <div className="rounded-xl bg-[#E9EEFB] p-3">
                <div className="max-w-[92%] rounded-2xl rounded-bl-md bg-white p-3 text-xs shadow-2xs">
                  {template.content.header && <p className="mb-1 font-bold">{template.content.header}</p>}
                  <p className="whitespace-pre-wrap break-words">{renderBody(template.content, sampleValues as Record<number, string>)}</p>
                  {template.content.footer && <p className="mt-1.5 text-[10px] text-neutral-500">{template.content.footer}</p>}
                </div>
                {template.content.buttons.map((button, index) => <div key={index} className="mt-1.5 max-w-[92%] rounded-xl bg-white px-3 py-2 text-center text-xs font-semibold text-sky-600">{button.text}</div>)}
              </div>
              <p className="text-[11px] text-neutral-500">{language}. {template.category === "MARKETING" ? "This is a marketing message. It only goes to people who agreed to receive them or who have written to you." : "This is a utility message."}</p>
              {template.content.variables.some((variable) => variable.source !== "NONE") && <p className="text-[11px] text-neutral-500">Each person&apos;s first name and your company name are filled in for them automatically. Someone with no name is greeted as &ldquo;there&rdquo;.</p>}
              {typed.map((variable) => (
                <div key={variable.index} className="space-y-1">
                  <Label htmlFor={`val-${variable.index}`} className="text-xs font-semibold">{variable.label} <span className="font-normal text-neutral-400">(the same for everyone)</span></Label>
                  <Input id={`val-${variable.index}`} value={values[String(variable.index)] ?? ""} onChange={(event) => setValues((all) => ({ ...all, [String(variable.index)]: event.target.value }))} maxLength={200} placeholder={variable.example} className="h-10 rounded-xl border-[#C7D1EE]" />
                </div>
              ))}
            </>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold">3. Choose who gets it</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {([["ALL", "Everyone with a phone number", "Every lead in your list."], ["FILTERED", "Only some people", "Narrow it by source, stage or date."]] as const).map(([mode, title, hint]) => (
              <label key={mode} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${audience.mode === mode ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}>
                <input type="radio" name="audience-mode" checked={audience.mode === mode} onChange={() => setAudience({ ...audience, mode })} className="mt-0.5 accent-[#1212C8]" />
                <span><span className="font-semibold">{title}</span><span className="block text-neutral-500">{hint}</span></span>
              </label>
            ))}
          </div>
          {audience.mode === "FILTERED" && (
            <div className="space-y-4 rounded-xl bg-[#F5F8FF] p-4 text-xs">
              {sources.length > 0 && (
                <fieldset>
                  <legend className="mb-1.5 font-semibold">Where they came from</legend>
                  <div className="flex flex-wrap gap-2">{sources.map((source) => <label key={source.id} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5"><input type="checkbox" checked={audience.sourceIds.includes(source.id)} onChange={() => setAudience({ ...audience, sourceIds: toggle(audience.sourceIds, source.id) })} className="accent-[#1212C8]" />{source.name}</label>)}</div>
                </fieldset>
              )}
              <fieldset>
                <legend className="mb-1.5 font-semibold">Where they are in your pipeline <span className="font-normal text-neutral-500">(leave empty for any)</span></legend>
                <div className="flex flex-wrap gap-2">
                  {stages.map((stage) => <label key={stage.id} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5"><input type="checkbox" checked={audience.stageIds.includes(stage.id)} onChange={() => setAudience({ ...audience, stageIds: toggle(audience.stageIds, stage.id) })} className="accent-[#1212C8]" />{stage.name}<span className="text-[10px] text-neutral-400">{stage.pipeline}</span></label>)}
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5"><input type="checkbox" checked={audience.includeNoPipeline} onChange={() => setAudience({ ...audience, includeNoPipeline: !audience.includeNoPipeline })} className="accent-[#1212C8]" />Not in a pipeline yet</label>
                </div>
              </fieldset>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 font-semibold">Came in from<Input type="date" value={audience.from ?? ""} onChange={(event) => setAudience({ ...audience, from: event.target.value || undefined })} className="h-9 rounded-lg border-[#C7D1EE] bg-white text-xs font-normal" /></label>
                <label className="space-y-1 font-semibold">Came in until<Input type="date" value={audience.to ?? ""} onChange={(event) => setAudience({ ...audience, to: event.target.value || undefined })} className="h-9 rounded-lg border-[#C7D1EE] bg-white text-xs font-normal" /></label>
              </div>
            </div>
          )}
          <label className="block space-y-1 text-xs font-semibold">Send to at most <span className="font-normal text-neutral-400">(optional, newest leads first)</span>
            <Input inputMode="numeric" value={audience.limit ? String(audience.limit) : ""} onChange={(event) => { const n = Number(event.target.value.replace(/\D/g, "")); setAudience({ ...audience, limit: n > 0 ? Math.min(n, 10000) : undefined }) }} placeholder="Everyone who qualifies" className="h-9 w-56 rounded-lg border-[#C7D1EE] text-xs font-normal" />
          </label>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold">4. When</h2>
          <div className="flex flex-wrap gap-2">
            {([["NOW", "Send now"], ["LATER", "Schedule for later"]] as const).map(([value, label]) => (
              <label key={value} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${when === value ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}><input type="radio" name="when" checked={when === value} onChange={() => setWhen(value)} className="accent-[#1212C8]" />{label}</label>
            ))}
          </div>
          {when === "LATER" && (
            <div className="space-y-1">
              <Input type="datetime-local" aria-label="Send at" value={at} onChange={(event) => setAt(event.target.value)} className="h-10 w-64 rounded-xl border-[#C7D1EE]" />
              <p className="text-[11px] text-neutral-500">In your computer&apos;s time. Your company works in {timezone}.</p>
              {scheduleBad && at && <p className="text-[11px] text-red-600">Choose a time at least a minute from now.</p>}
            </div>
          )}
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-5 lg:self-start">
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="text-sm font-bold">Before you send</h2>{previewing && <Loader2 className="size-4 animate-spin text-neutral-400" />}</div>
          {problem && <p className="mt-3 text-xs text-red-600">{problem}</p>}
          {preview && (
            <div className="mt-3 space-y-3 text-xs">
              <div>
                <p className="text-3xl font-extrabold text-foreground">{preview.counts.willSend.toLocaleString("en-IN")}</p>
                <p className="text-neutral-600">{preview.counts.willSend === 1 ? "person" : "people"} will get this</p>
              </div>
              {Object.keys(preview.counts.leftOut).length > 0 && (
                <div className="rounded-xl bg-[#F5F8FF] p-3">
                  <p className="mb-1.5 font-semibold text-neutral-700">Left out</p>
                  <ul className="space-y-1">{(Object.entries(preview.counts.leftOut) as [SkipReason, number][]).map(([reason, count]) => <li key={reason} className="flex justify-between gap-2 text-neutral-600"><span>{SKIP_LABEL[reason]}</span><span className="font-semibold text-neutral-800">{count.toLocaleString("en-IN")}</span></li>)}</ul>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-[#EEF2FB] pt-3">
                <span className="text-neutral-600">Estimated cost</span>
                <span className="text-base font-bold text-foreground">{preview.estimatedCost === null ? "Not available" : inr(preview.estimatedCost)}</span>
              </div>
              <p className="text-[11px] text-neutral-500">{preview.rate ? `About ${inr(preview.rate.price)} per message at Meta's India rate.` : ""} Meta bills the real amount to your own Meta account. This is only a guide.</p>
              <p className="text-[11px] text-neutral-500">Meta lets your business message {preview.today.cap.toLocaleString("en-IN")} different people a day, shared by all your numbers. {preview.today.used.toLocaleString("en-IN")} so far today.{preview.counts.willSend > preview.today.room ? ` This campaign has more, so it will be spread over about ${preview.today.days} days.` : ""}</p>
              {preview.check.problems.map((message) => <p key={message} className="flex gap-1.5 rounded-lg bg-red-50 p-2 text-red-700"><CircleAlert className="mt-0.5 size-3.5 shrink-0" />{message}</p>)}
              {preview.check.ok && <p className="flex gap-1.5 text-emerald-700"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />Within your plan.</p>}
            </div>
          )}
          <Button disabled={!canLaunch || pending} onClick={() => setConfirming(true)} className="mt-4 h-10 w-full rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
            {when === "LATER" ? <CalendarClock className="mr-1.5 size-4" /> : <Send className="mr-1.5 size-4" />}{when === "LATER" ? "Schedule campaign" : "Send campaign"}
          </Button>
          {!canLaunch && !previewing && <p className="mt-2 text-[11px] text-neutral-500">{name.trim().length < 2 ? "Give it a name. " : ""}{missingTyped ? `Fill in “${missingTyped.label}”. ` : ""}{scheduleBad ? "Choose a time. " : ""}</p>}
        </div>
      </aside>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{when === "LATER" ? "Schedule this campaign?" : "Send this campaign now?"}</AlertDialogTitle>
            <AlertDialogDescription>
              “{name}” goes to {preview?.counts.willSend.toLocaleString("en-IN")} {preview?.counts.willSend === 1 ? "person" : "people"}
              {preview?.estimatedCost !== null && preview?.estimatedCost !== undefined ? `, at an estimated cost of ${inr(preview.estimatedCost)}` : ""}.
              {when === "LATER" && scheduleTime ? ` It starts at ${scheduleTime.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.` : ""} The list of people is fixed once you confirm. You can pause or cancel it afterwards, but messages already sent cannot be taken back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Go back</AlertDialogCancel>
            <AlertDialogAction disabled={pending} onClick={(event) => { event.preventDefault(); launch() }}>{pending ? "Starting…" : when === "LATER" ? "Schedule" : "Send"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
