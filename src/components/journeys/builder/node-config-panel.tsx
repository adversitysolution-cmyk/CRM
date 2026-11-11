"use client"

import { Pencil, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { MAX_WAIT_MINUTES, durationMinutes, nodeTypeDef, type Duration } from "@/lib/journeys/graph"
import { CATEGORY_STYLE, NODE_ICONS } from "@/components/journeys/builder/node-visuals"
import type { JourneyFlowNode } from "@/components/journeys/builder/journey-node"
import type { JourneySender } from "@/components/journeys/builder/email-step-sheet"
import { emailHasContent } from "@/lib/journeys/email-links"
import { ConditionEditor, MultiPick } from "@/components/journeys/builder/condition-editor"
import { useLookups } from "@/components/journeys/builder/lookups"
import type { EmailDesign } from "@/lib/campaign-design"
import { fillTokens, JOURNEY_TOKENS } from "@/lib/journeys/whatsapp-rules"
import { renderBody } from "@/lib/whatsapp/templates"

export function NodeConfigPanel({ node, senders, onChange, onDelete, onEditEmail, onClose }: {
  node: JourneyFlowNode | undefined
  senders: JourneySender[]
  onChange: (id: string, config: Record<string, unknown>) => void
  onDelete: (id: string) => void
  onEditEmail: (id: string) => void
  onClose: () => void
}) {
  const lookups = useLookups()
  if (!node) return null
  const def = nodeTypeDef(node.data.nodeType)
  if (!def) return null
  const Icon = NODE_ICONS[def.type]
  const config = node.data.config
  const set = (patch: Record<string, unknown>) => onChange(node.id, { ...config, ...patch })
  const isWait = def.type === "rule.wait" || def.type === "rule.wait_click"
  const duration = config as Partial<Duration>
  const tooLong = isWait && durationMinutes({ amount: Number(duration.amount) || 0, unit: duration.unit ?? "days" }) > MAX_WAIT_MINUTES
  return <aside className="absolute inset-y-0 right-0 z-10 w-72 shrink-0 overflow-y-auto border-l border-[#DCE3F5] bg-white p-5 shadow-lg lg:static lg:shadow-none" aria-label="Step settings">
    <div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2.5"><span className={`flex size-9 items-center justify-center rounded-xl ${CATEGORY_STYLE[def.category].chip}`}><Icon className="size-4" /></span><div><p className="text-sm font-bold text-foreground">{def.label}</p><p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">{CATEGORY_STYLE[def.category].label}</p></div></div><Button type="button" variant="ghost" size="icon" className="size-7 lg:hidden" onClick={onClose} aria-label="Close settings"><X className="size-4" /></Button></div>
    <p className="mt-3 text-xs leading-snug text-neutral-500">{def.description}</p>
    <div className="mt-5 space-y-4">
      {def.type === "action.email" && <div className="space-y-3"><dl className="space-y-2 rounded-xl bg-[#F5F8FF] p-3 text-xs">{[
        ["Sender", senders.find((sender) => sender.id === config.senderId)?.name],
        ["Subject", typeof config.subject === "string" ? config.subject : undefined],
        ["Content", emailHasContent(config.design as EmailDesign | undefined) ? "Designed" : undefined],
        ["Click tracking", config.clickMode === "any" ? "Any link" : typeof config.mainLink === "string" ? "One main link" : undefined],
      ].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt className="text-neutral-500">{label}</dt><dd className={`truncate text-right font-semibold ${value ? "text-foreground" : "text-amber-700"}`}>{value ?? "Not set"}</dd></div>)}</dl><Button type="button" onClick={() => onEditEmail(node.id)} className="w-full rounded-xl bg-brand text-xs text-white hover:bg-brand-700"><Pencil className="mr-1.5 size-3.5" />Edit email</Button></div>}
      {def.type === "action.whatsapp" && (() => {
        const template = lookups.whatsapp.templates.find((item) => item.id === config.templateId)
        const values = (config.values && typeof config.values === "object" ? config.values : {}) as Record<string, string>
        const example = { name: "Asha Kumar", company: "Your company", purchase: { product: "MacBook Air", version: "M3, 16 GB", price: "₹1,14,900", date: "12 Mar 2027", warrantyUntil: "12 Mar 2028", receiptLink: "https://…/r/abc", reviewLink: "https://…/review" } }
        const preview = template ? renderBody({ body: template.body }, Object.fromEntries(template.variables.map((variable) => [variable.index, values[String(variable.index)]?.trim() ? fillTokens(values[String(variable.index)], example) : variable.source === "FIRST_NAME" ? "Asha" : variable.source === "COMPANY" ? example.company : `{{${variable.index}}}`]))) : null
        return <div className="space-y-3">
          {!lookups.whatsapp.available && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{lookups.whatsapp.reason}</p>}
          <div className="space-y-2"><Label>Template to send</Label>
            <Select value={typeof config.templateId === "string" ? config.templateId : ""} onValueChange={(templateId) => set({ templateId, values: {} })}><SelectTrigger className="h-9 w-full rounded-xl text-sm" aria-label="WhatsApp template"><SelectValue placeholder="Choose a template" /></SelectTrigger><SelectContent>{lookups.whatsapp.templates.map((item) => <SelectItem key={item.id} value={item.id}>{item.name} · {item.language}{item.category === "MARKETING" ? " · marketing" : ""}</SelectItem>)}</SelectContent></Select>
            {lookups.whatsapp.templates.length === 0 && lookups.whatsapp.available && <p className="text-[11px] text-neutral-500">No approved templates yet. Create one under WhatsApp, then Templates, and wait for Meta to approve it.</p>}
          </div>
          {template && template.variables.map((variable) => <div key={variable.index} className="space-y-1"><Label htmlFor={`cfg-v${variable.index}`} className="text-xs">{variable.label}</Label>
            {variable.source === "NONE"
              ? <Input id={`cfg-v${variable.index}`} value={values[String(variable.index)] ?? ""} maxLength={200} placeholder={variable.example} onChange={(e) => set({ values: { ...values, [String(variable.index)]: e.target.value } })} className="h-9 rounded-xl text-sm" />
              : <p className="rounded-lg bg-[#F5F8FF] px-2.5 py-2 text-[11px] text-neutral-600">Filled in automatically ({variable.source === "FIRST_NAME" ? "the lead's first name" : "your company name"}).</p>}
          </div>)}
          {template && template.variables.some((variable) => variable.source === "NONE") && <p className="text-[11px] text-neutral-500">You can use {JOURNEY_TOKENS.map((token) => token.token).join(", ")} in the text. They are filled in for each lead.</p>}
          {preview && <div className="rounded-xl bg-[#DDE6FF] p-2.5 text-xs"><p className="whitespace-pre-wrap">{preview}</p></div>}
          <p className="text-[11px] leading-relaxed text-neutral-500">Sent only during your opening hours. It is skipped for people who opted out, are not on WhatsApp, or have not agreed to offers (for marketing templates). If a person replies or calls, this journey is put on hold for that lead.</p>
        </div>
      })()}
      {def.type === "action.call_task" && <div className="space-y-3">
        <div className="space-y-2"><Label htmlFor="cfg-task-note">What should they do?</Label><Textarea id="cfg-task-note" value={String(config.note ?? "")} maxLength={300} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Call to understand what they need and offer a demo" className="min-h-20 rounded-xl text-sm" /></div>
        <div className="space-y-2"><Label htmlFor="cfg-task-due">Due within (opening hours)</Label><div className="flex items-center gap-2"><Input id="cfg-task-due" type="number" min={1} max={720} value={typeof config.dueInHours === "number" ? config.dueInHours : 4} onChange={(e) => set({ dueInHours: Math.min(720, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })} className="h-9 w-24 rounded-xl text-sm" /><span className="text-xs text-neutral-500">hours</span></div></div>
        <p className="text-[11px] leading-relaxed text-neutral-500">The lead&apos;s owner is notified, the lead&apos;s next follow-up is set to the due time, and it shows on their Today list. The journey carries on at once, so add a Wait after it for the time they need.</p>
      </div>}
      {def.type === "action.mark_interest" && <div className="space-y-3">
        <div className="space-y-2"><Label>How interested</Label>
          <Select value={config.level === "INTERESTED" ? "INTERESTED" : "VERY_INTERESTED"} onValueChange={(level) => set({ level })}><SelectTrigger className="h-9 w-full rounded-xl text-sm" aria-label="Interest level"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="INTERESTED">Interested</SelectItem><SelectItem value="VERY_INTERESTED">Very interested</SelectItem></SelectContent></Select></div>
        <label className="flex cursor-pointer items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5 size-4 rounded border-[#DCE3F5]" checked={config.push !== false} onChange={(e) => set({ push: e.target.checked })} /><span><span className="font-semibold text-foreground">Push to a telecaller</span><br /><span className="text-neutral-500">A lead with no telecaller goes to whoever has the fewest open leads. If it already has one, that person is told and the lead is due now.</span></span></label>
        <div className="space-y-2"><Label htmlFor="cfg-interest-note">Note for the telecaller <span className="font-normal text-neutral-500">(optional)</span></Label><Textarea id="cfg-interest-note" value={String(config.note ?? "")} maxLength={300} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Ask what they liked on the shop page and offer a demo" className="min-h-20 rounded-xl text-sm" /></div>
        <p className="text-[11px] leading-relaxed text-neutral-500">The lead gets a badge with the reason (for example “Clicked links 3 times in this journey”). It is shown in the leads list, on top of the call list and on the lead. A journey only raises this, never lowers it.</p>
      </div>}
      {def.type === "action.follow_up" && <div className="space-y-2"><Label htmlFor="cfg-note">Note for the owner <span className="font-normal text-neutral-500">(optional)</span></Label><Textarea id="cfg-note" value={String(config.note ?? "")} maxLength={500} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. No reply after 4 emails" className="min-h-20 rounded-xl text-sm" /><p className="text-[11px] text-neutral-500">The owner is notified and decides which telecaller to assign. The lead stage never changes.</p></div>}
      {isWait && <div className="space-y-2"><Label htmlFor="cfg-amount">{def.type === "rule.wait" ? "Wait for" : "Wait up to"}</Label><div className="flex gap-2"><Input id="cfg-amount" type="number" min={1} max={MAX_WAIT_MINUTES} value={duration.amount ?? ""} onChange={(e) => set({ amount: Math.max(0, Math.floor(Number(e.target.value)) || 0) })} className="h-9 w-24 rounded-xl text-sm" /><Select value={duration.unit ?? "days"} onValueChange={(unit) => set({ unit })}><SelectTrigger className="h-9 flex-1 rounded-xl text-sm" aria-label="Unit"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="minutes">Minutes</SelectItem><SelectItem value="hours">Hours</SelectItem><SelectItem value="days">Days</SelectItem></SelectContent></Select></div>{tooLong && <p role="alert" className="text-xs text-red-600">Waits can be at most 90 days.</p>}{def.type === "rule.wait_click" && <div className="space-y-2 pt-1"><Label htmlFor="cfg-min-clicks">Clicks needed</Label><div className="flex items-center gap-2"><Input id="cfg-min-clicks" type="number" min={1} max={20} value={typeof config.minClicks === "number" ? config.minClicks : 1} onChange={(e) => set({ minClicks: Math.min(20, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })} className="h-9 w-24 rounded-xl text-sm" /><span className="text-xs text-neutral-600">{Number(config.minClicks) > 1 ? "real clicks" : "click"}</span></div><p className="text-[11px] text-neutral-500">When the lead reaches this many real clicks on the email before the time is up, the Clicked branch runs immediately. Otherwise the No click branch runs when time is up. With “Any link” click tracking, every link counts.</p></div>}</div>}
      {def.type === "trigger.form" && <div className="space-y-2"><Label>Which form</Label>
        <Select value={typeof config.formId === "string" ? config.formId : "any"} onValueChange={(value) => set({ formId: value === "any" ? undefined : value })}><SelectTrigger className="h-9 w-full rounded-xl text-sm" aria-label="Form"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="any">Any form</SelectItem>{lookups.forms.map((form) => <SelectItem key={form.id} value={form.id}>{form.name}</SelectItem>)}</SelectContent></Select>
        <p className="text-[11px] text-neutral-500">Starts the moment someone submits the form. Add an email with “Reply to their submission” to send a thank-you.</p></div>}
      {def.type === "trigger.new_lead" && <div className="space-y-3"><div className="space-y-2"><Label>Lead sources</Label><MultiPick label="lead sources" options={lookups.sources} selected={Array.isArray(config.sourceIds) ? (config.sourceIds as string[]) : []} onChange={(sourceIds) => set({ sourceIds })} /><p className="text-[11px] text-neutral-500">None selected means every source.</p></div>
        <div className="space-y-2"><Label>Pipeline</Label><Select value={typeof config.pipelineId === "string" ? config.pipelineId : "any"} onValueChange={(value) => set({ pipelineId: value === "any" ? undefined : value })}><SelectTrigger className="h-9 w-full rounded-xl text-sm" aria-label="Pipeline"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="any">Any pipeline</SelectItem>{lookups.pipelines.map((pipeline) => <SelectItem key={pipeline.id} value={pipeline.id}>{pipeline.name}</SelectItem>)}</SelectContent></Select></div></div>}
      {def.type === "trigger.stage" && <div className="space-y-2"><Label>When a lead enters</Label><Select value={typeof config.stageId === "string" ? config.stageId : ""} onValueChange={(stageId) => set({ stageId })}><SelectTrigger className="h-9 w-full rounded-xl text-sm" aria-label="Stage"><SelectValue placeholder="Choose a stage" /></SelectTrigger><SelectContent>{lookups.stages.map((stage) => <SelectItem key={stage.id} value={stage.id}>{stage.pipelineName} · {stage.name}</SelectItem>)}</SelectContent></Select><p className="text-[11px] text-neutral-500">Leads that move into this stage from now on will enter the journey.</p></div>}
      {def.type === "rule.condition" && <ConditionEditor config={config} onChange={(next) => onChange(node.id, next)} />}
      {!["action.email", "action.whatsapp", "action.call_task", "action.follow_up", "action.mark_interest", "rule.wait", "rule.wait_click", "trigger.form", "trigger.new_lead", "trigger.stage", "rule.condition"].includes(def.type) && <p className="text-xs text-neutral-500">This step has no settings.</p>}
    </div>
    {node.data.issues.length > 0 && <ul className="mt-5 space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{node.data.issues.map((issue) => <li key={issue}>• {issue}</li>)}</ul>}
    <Button type="button" variant="outline" onClick={() => onDelete(node.id)} className="mt-6 w-full rounded-xl text-xs text-red-600 hover:text-red-700"><Trash2 className="mr-1.5 size-3.5" />Delete step</Button>
  </aside>
}
