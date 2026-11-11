"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { saveTemplate } from "@/actions/pipeline-templates"
import { STAGE_PALETTE, TEMPLATE_LIMITS, type TemplateStage, type TemplateStageKind } from "@/lib/pipeline-templates"

const START: TemplateStage[] = [
  { name: "New enquiry", color: STAGE_PALETTE[0], kind: "OPEN" },
  { name: "Contacted", color: STAGE_PALETTE[1], kind: "OPEN" },
  { name: "Won", color: STAGE_PALETTE[6], kind: "WON" },
  { name: "Lost", color: STAGE_PALETTE[7], kind: "LOST" },
]
const KIND_LABEL: Record<TemplateStageKind, string> = { OPEN: "In progress", WON: "Won", LOST: "Lost" }

/** Create or edit a template: a name and an ordered list of stages. The first stage is where new leads start. */
export function TemplateEditorDialog({ template, children }: {
  template?: { id: string; name: string; description: string; stages: TemplateStage[] }
  /** The button that opens the dialog. */
  children: (open: () => void) => React.ReactNode
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [stages, setStages] = React.useState<TemplateStage[]>(START)
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  function openDialog() {
    setName(template?.name ?? "")
    setDescription(template?.description ?? "")
    setStages(template ? template.stages.map((stage) => ({ ...stage })) : START.map((stage) => ({ ...stage })))
    setError(null)
    setOpen(true)
  }
  const patch = (index: number, change: Partial<TemplateStage>) => setStages((current) => current.map((stage, i) => (i === index ? { ...stage, ...change } : stage)))
  const move = (index: number, step: number) => setStages((current) => {
    const target = index + step
    if (target < 0 || target >= current.length) return current
    const next = [...current]; [next[index], next[target]] = [next[target], next[index]]
    return next
  })

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true); setError(null)
    try {
      const result = await saveTemplate({ id: template?.id, name, description, stages })
      if (!result.ok) { setError(result.message ?? "Could not save the template"); return }
      toast.success(template ? "Template updated" : "Template saved")
      setOpen(false)
      router.refresh()
    } catch {
      setError("Could not reach the server. Nothing was saved. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {children(openDialog)}
      <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next) }}>
        <DialogContent className="max-h-[92vh] gap-0 overflow-hidden rounded-2xl border-[#DCE3F5] bg-white p-0 sm:max-w-xl">
          <DialogHeader className="border-b border-[#E5EBFA] p-5 pb-4">
            <DialogTitle>{template ? "Edit template" : "New template"}</DialogTitle>
            <DialogDescription>A template is a saved set of stages. Anyone who builds a pipeline can start from it.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-col">
            <div className="max-h-[58vh] space-y-4 overflow-y-auto p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="t-name">Template name</Label><Input id="t-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required placeholder="e.g. Wedding enquiries" className="h-10 rounded-xl" /></div>
                <div className="space-y-1.5"><Label htmlFor="t-desc">Short description <span className="font-normal text-neutral-500">(optional)</span></Label><Input id="t-desc" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={240} placeholder="When to use it" className="h-10 rounded-xl" /></div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-neutral-700">Stages, in order</p>
                <ol className="space-y-2">
                  {stages.map((stage, index) => (
                    <li key={index} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DCE3F5] bg-white p-2">
                      <span className="w-5 text-center text-[11px] font-bold text-neutral-400">{index + 1}</span>
                      <label className="relative flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#DCE3F5]" title="Stage colour">
                        <span className="size-4 rounded-full" style={{ backgroundColor: stage.color }} />
                        <select aria-label={`Colour for stage ${index + 1}`} value={stage.color} onChange={(event) => patch(index, { color: event.target.value })} className="absolute inset-0 cursor-pointer opacity-0">
                          {STAGE_PALETTE.map((color) => <option key={color} value={color}>{color}</option>)}
                        </select>
                      </label>
                      <Input aria-label={`Name of stage ${index + 1}`} value={stage.name} onChange={(event) => patch(index, { name: event.target.value })} maxLength={60} className="h-9 min-w-0 flex-1 rounded-lg text-sm" />
                      <select aria-label={`What stage ${index + 1} means`} value={stage.kind} onChange={(event) => patch(index, { kind: event.target.value as TemplateStageKind })} disabled={index === 0} title={index === 0 ? "New leads start here" : undefined} className="h-9 rounded-lg border border-[#DCE3F5] bg-white px-2 text-xs disabled:opacity-60">
                        {(Object.keys(KIND_LABEL) as TemplateStageKind[]).map((kind) => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
                      </select>
                      <div className="flex shrink-0 gap-0.5">
                        <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move up" className="rounded-md p-1.5 text-neutral-500 hover:bg-brand-50 disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                        <button type="button" onClick={() => move(index, 1)} disabled={index === stages.length - 1} aria-label="Move down" className="rounded-md p-1.5 text-neutral-500 hover:bg-brand-50 disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
                        <button type="button" onClick={() => setStages((current) => current.filter((_, i) => i !== index))} disabled={stages.length <= TEMPLATE_LIMITS.minStages} aria-label="Remove stage" className="rounded-md p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><Trash2 className="size-3.5" /></button>
                      </div>
                    </li>
                  ))}
                </ol>
                <Button type="button" variant="outline" size="sm" onClick={() => setStages((current) => [...current, { name: "", color: STAGE_PALETTE[1], kind: "OPEN" }])} disabled={stages.length >= TEMPLATE_LIMITS.maxStages} className="mt-2 rounded-lg text-xs"><Plus className="mr-1 size-3.5" />Add a stage</Button>
                <p className="mt-2 text-xs leading-5 text-neutral-500">The first stage is where new leads start. Mark the stage where you win a lead as <strong>Won</strong> and where you lose one as <strong>Lost</strong>, so your reports count them correctly.</p>
              </div>
              {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</p>}
            </div>
            <DialogFooter className="border-t border-[#E5EBFA] bg-[#F8FAFF] p-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving} className="rounded-xl text-xs font-semibold">Cancel</Button>
              <Button type="submit" disabled={saving || !name.trim()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{saving ? <Loader2 className="size-4 animate-spin" /> : template ? "Save changes" : "Save template"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function EditTemplateButton({ template }: { template: { id: string; name: string; description: string; stages: TemplateStage[] } }) {
  return <TemplateEditorDialog template={template}>{(open) => <Button type="button" variant="outline" size="sm" onClick={open} className="h-8 rounded-lg text-xs"><Pencil className="mr-1.5 size-3" />Edit</Button>}</TemplateEditorDialog>
}

export function NewTemplateButton() {
  return <TemplateEditorDialog>{(open) => <Button type="button" onClick={open} variant="outline" className="h-9 rounded-xl border-brand text-xs font-semibold text-brand hover:bg-brand-50"><Plus className="mr-1.5 size-3.5" />New template</Button>}</TemplateEditorDialog>
}
