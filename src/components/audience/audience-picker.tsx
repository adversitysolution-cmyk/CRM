"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2, Search, Users } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { type AudienceSelection } from "@/lib/campaign-audience-schema"

const stages = ["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP", "CONVERTED", "NOT_INTERESTED", "LOST"] as const
const stageLabel: Record<string, string> = { NEW: "New", ATTEMPTED: "Attempted", CONTACTED: "Contacted", FOLLOW_UP: "Follow up", CONVERTED: "Converted", NOT_INTERESTED: "Not interested", LOST: "Lost" }
export type AudiencePreview = { matching: number; uniqueValid: number; noEmail: number; suppressed: number; available: number; eligible: number; recipients: { id: string; name: string | null; email: string; sourceName: string; stage: string }[] }
export type AudienceLeadOption = { id: string; name: string | null; email: string | null; sourceName: string }

export type AudienceApi = {
  preview: (selection: AudienceSelection) => Promise<{ ok: true; data: AudiencePreview } | { ok: false; message?: string }>
  search: (query: string) => Promise<AudienceLeadOption[]>
  getLeads: (ids: string[]) => Promise<AudienceLeadOption[]>
}

/**
 * Who-should-receive-it picker shared by campaigns and journeys. It owns the
 * selection UI and live preview; the caller supplies the server calls (scoped
 * to its own campaign or journey) and the action footer.
 */
export function AudiencePicker({ api, sources, initial, onChange, onPreview, footer }: {
  api: AudienceApi; sources: { id: string; name: string }[]; initial: AudienceSelection; onChange?: (selection: AudienceSelection) => void; onPreview?: (preview: AudiencePreview | null) => void
  footer: (state: { selection: AudienceSelection; preview: AudiencePreview | null; previewing: boolean }) => React.ReactNode
}) {
  const [selection, setSelection] = React.useState<AudienceSelection>(initial)
  const [preview, setPreview] = React.useState<AudiencePreview | null>(null)
  const [previewing, setPreviewing] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const [results, setResults] = React.useState<AudienceLeadOption[]>([])
  const [chosen, setChosen] = React.useState<AudienceLeadOption[]>([])
  const selectionKey = JSON.stringify(selection)
  React.useEffect(() => { onPreview?.(preview) }, [preview]) // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (!initial.leadIds.length) return
    let active = true
    api.getLeads(initial.leadIds).then((leads) => {
      if (active) setChosen((current) => [...leads, ...current.filter((lead) => !leads.some((saved) => saved.id === lead.id))])
    }).catch(() => {})
    return () => { active = false }
  }, [api, initial.leadIds])
  React.useEffect(() => {
    let active = true
    const handle = setTimeout(async () => {
      setPreviewing(true)
      try {
        const result = await api.preview(selection)
        if (active) { if (result.ok) setPreview(result.data); else { setPreview(null); toast.error(result.message) } }
      } catch {
        if (active) { setPreview(null); toast.error("Could not calculate the audience. Try again") }
      } finally { if (active) setPreviewing(false) }
    }, 350)
    return () => { active = false; clearTimeout(handle) }
  }, [api, selectionKey]) // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (selection.mode !== "MANUAL" || search.trim().length < 2) { setResults([]); return }
    let active = true
    const handle = setTimeout(async () => {
      try { const leads = await api.search(search); if (active) setResults(leads) }
      catch { if (active) setResults([]) }
    }, 300)
    return () => { active = false; clearTimeout(handle) }
  }, [api, search, selection.mode])
  function update(patch: Partial<AudienceSelection>) { const next = { ...selection, ...patch }; setPreview(null); setSelection(next); onChange?.(next) }
  function toggleSource(id: string, checked: boolean) { update({ sourceIds: checked ? [...selection.sourceIds, id] : selection.sourceIds.filter((sourceId) => sourceId !== id) }) }
  function toggleStage(stage: typeof stages[number], checked: boolean) { update({ stages: checked ? [...selection.stages, stage] : selection.stages.filter((value) => value !== stage) }) }
  function addLead(lead: AudienceLeadOption) { if (!selection.leadIds.includes(lead.id) && selection.leadIds.length < 500) { update({ leadIds: [...selection.leadIds, lead.id] }); setChosen((rows) => [...rows, lead]) } }
  return <div className="space-y-6"><div role="radiogroup" aria-label="Audience selection" className="grid gap-2 sm:grid-cols-3">{([{ id: "ALL", title: "All leads", note: "Everyone with an email" }, { id: "FILTERED", title: "Filter leads", note: "Choose source and stage" }, { id: "MANUAL", title: "Choose people", note: "Find specific leads" }] as const).map((mode) => <button key={mode.id} type="button" role="radio" aria-checked={selection.mode === mode.id} onClick={() => update({ mode: mode.id })} className={`rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-brand ${selection.mode === mode.id ? "border-brand bg-[#F5F8FF]" : "border-[#DCE3F5] bg-white hover:border-[#A9B7E0]"}`}><span className="block text-xs font-semibold text-foreground">{mode.title}</span><span className="mt-1 block text-[11px] text-neutral-500">{mode.note}</span></button>)}</div>
{selection.mode !== "MANUAL" && <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4"><Label htmlFor="audience-limit" className="text-xs">Send to only the first</Label><Input id="audience-limit" type="number" min={1} max={10000} inputMode="numeric" value={selection.limit ?? ""} onChange={(event) => { const n = Math.floor(Number(event.target.value)); update({ limit: event.target.value && n >= 1 ? Math.min(n, 10000) : undefined }) }} placeholder="All" className="h-9 w-24 bg-white text-xs" /><span className="text-[11px] text-neutral-500">people (optional). Leave empty to send to everyone who matches.</span></div>}
    {selection.mode === "FILTERED" && <div className="space-y-5 rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-5"><div><Label>How interested</Label><p className="mb-2 text-[11px] text-neutral-500">A journey marks people who keep clicking your links. Pick them so you never miss them.</p><div role="radiogroup" aria-label="How interested" className="grid gap-2 sm:grid-cols-3">{([{ id: undefined, title: "Everyone" }, { id: "any", title: "Interested or more" }, { id: "very", title: "Very interested only" }] as const).map((option) => <button key={option.title} type="button" role="radio" aria-checked={selection.interest === option.id} onClick={() => update({ interest: option.id })} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${selection.interest === option.id ? "border-brand bg-white text-brand" : "border-[#DCE3F5] bg-white text-neutral-700 hover:bg-[#ECF1FF]"}`}>{option.title}</button>)}</div></div><div><Label>Lead sources</Label><p className="mb-2 text-[11px] text-neutral-500">No selection means all sources.</p><div className="grid max-h-36 gap-1 overflow-y-auto sm:grid-cols-2">{sources.map((source) => <label key={source.id} className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs"><Checkbox checked={selection.sourceIds.includes(source.id)} onCheckedChange={(checked) => toggleSource(source.id, checked === true)} />{source.name}</label>)}{!sources.length && <p className="text-xs text-neutral-500">No lead sources yet.</p>}</div></div><div><Label>Lead stages</Label><p className="mb-2 text-[11px] text-neutral-500">No selection means all stages.</p><div className="flex flex-wrap gap-2">{stages.map((stage) => <label key={stage} className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 text-xs"><Checkbox checked={selection.stages.includes(stage)} onCheckedChange={(checked) => toggleStage(stage, checked === true)} />{stageLabel[stage]}</label>)}</div></div><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="audience-from">Received from</Label><Input id="audience-from" type="date" value={selection.from ?? ""} onChange={(event) => update({ from: event.target.value || undefined })} className="bg-white" /></div><div className="space-y-1.5"><Label htmlFor="audience-to">Received to</Label><Input id="audience-to" type="date" value={selection.to ?? ""} onChange={(event) => update({ to: event.target.value || undefined })} className="bg-white" /></div></div></div>}
    {selection.mode === "MANUAL" && <div className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-5"><Label htmlFor="audience-search">Find leads by name or email</Label><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" /><Input id="audience-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search at least 2 characters" className="bg-white pl-9" /></div>{results.length > 0 && <div className="max-h-44 overflow-y-auto rounded-xl border border-[#DCE3F5] bg-white">{results.map((lead) => <button type="button" key={lead.id} disabled={selection.leadIds.includes(lead.id)} onClick={() => addLead(lead)} className="flex w-full items-center justify-between border-b border-[#E9EEFC] px-3 py-2 text-left text-xs hover:bg-[#F5F8FF] disabled:opacity-50"><span><strong>{lead.name ?? "Unnamed lead"}</strong><span className="ml-2 text-neutral-500">{lead.email}</span></span><span className="text-neutral-500">{selection.leadIds.includes(lead.id) ? "Added" : "Add"}</span></button>)}</div>}<div className="flex flex-wrap gap-1.5">{selection.leadIds.map((id) => <button type="button" key={id} onClick={() => update({ leadIds: selection.leadIds.filter((value) => value !== id) })} className="rounded-full bg-white px-2.5 py-1 text-[11px] text-neutral-700 ring-1 ring-[#DCE3F5] hover:bg-red-50" title="Remove lead">{chosen.find((lead) => lead.id === id)?.name ?? id.slice(0, 8)} ×</button>)}</div><p className="text-[11px] text-neutral-500">Up to 500 manually selected leads.</p></div>}
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5"><div className="flex items-center justify-between"><div><h3 className="flex items-center gap-2 text-sm font-bold text-foreground"><Users className="size-4" />Audience preview</h3><p className="mt-1 text-xs text-neutral-500">A sample of the addresses that match your selection.</p></div>{previewing && <Loader2 className="size-4 animate-spin text-neutral-500" />}</div>{preview ? <><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Matching leads",preview.matching],["Valid, unique emails",preview.uniqueValid],["Blocked (unsubscribed or not confirmed)",preview.suppressed],["Will be sent to",preview.eligible]].map(([label,value]) => <div key={label} className="rounded-xl bg-[#F5F8FF] p-3"><span className="block text-xl font-bold tabular-nums text-foreground">{value}</span><span className="text-[11px] text-neutral-500">{label}</span></div>)}</div>{preview.noEmail > 0 && <p className="mt-3 text-[11px] text-neutral-500">{preview.noEmail} matching lead{preview.noEmail === 1 ? "" : "s"} skipped: missing, invalid or duplicate email.</p>}{selection.limit && preview.available > preview.eligible && <p className="mt-2 text-[11px] text-neutral-500">Limited to {preview.eligible} of {preview.available} available people (newest leads first).</p>}<div className="mt-4 max-h-48 overflow-y-auto">{preview.recipients.map((row) => <div key={row.id} className="flex justify-between gap-3 border-b border-[#E9EEFC] py-2 text-xs"><span className="truncate"><strong className="text-foreground">{row.name ?? "Unnamed lead"}</strong><span className="ml-2 text-neutral-500">{row.email}</span></span><span className="shrink-0 text-neutral-500">{row.sourceName}</span></div>)}{preview.eligible === 0 && <p className="py-4 text-center text-xs text-neutral-500">No selectable email addresses match.</p>}</div></> : <p className="mt-4 text-xs text-neutral-500">{previewing ? "Calculating recipients…" : "Change the selection to update the preview."}</p>}</div>
    {footer({ selection, preview, previewing })}
  </div>
}
