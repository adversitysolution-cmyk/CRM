"use client"

import * as React from "react"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus, Sparkles } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { createPipeline, type CreatePipelineResult } from "@/actions/pipelines"
import { navigationStore } from "@/lib/navigation-store"
import { StageStrip } from "@/components/pipelines/stage-strip"
import type { PipelineTemplateDef } from "@/lib/pipeline-templates"

const initialState: CreatePipelineResult = { ok: false }
const BLANK = "blank"

/** Creates a pipeline from a ready-made template (or from scratch). Everything can be renamed and changed afterwards. */
export function CreatePipelineDialog({ templates, defaultTemplateId = BLANK, label = "New pipeline", primary = true }: {
  templates: PipelineTemplateDef[]
  defaultTemplateId?: string
  label?: string
  primary?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const [templateId, setTemplateId] = React.useState(defaultTemplateId)
  const [name, setName] = React.useState("")
  const [state, formAction, pending] = useActionState(createPipeline, initialState)
  const router = useRouter()
  const chosen = templates.find((template) => template.id === templateId)

  React.useEffect(() => {
    if (state.ok && state.data) {
      setOpen(false)
      const to = `/dashboard/pipelines/${state.data.id}`
      navigationStore.set(to)
      router.push(to)
    }
  }, [state, router])

  function openDialog() {
    setTemplateId(defaultTemplateId)
    setName(templates.find((template) => template.id === defaultTemplateId)?.name ?? "")
    setOpen(true)
  }
  function choose(id: string) {
    const previous = templates.find((template) => template.id === templateId)?.name ?? ""
    setTemplateId(id)
    // Suggest the template's name, unless the person has already typed their own.
    if (!name.trim() || name === previous) setName(templates.find((template) => template.id === id)?.name ?? "")
  }

  return (
    <>
      <Button onClick={openDialog} variant={primary ? "default" : "outline"} className={primary ? "h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-sm hover:bg-brand-700" : "h-9 rounded-xl border-brand text-xs font-semibold text-brand hover:bg-brand-50"}>
        <Plus className="mr-1.5 size-3.5" />
        {label}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] gap-0 overflow-hidden rounded-2xl border-[#DCE3F5] bg-white p-0 sm:max-w-2xl">
          <DialogHeader className="border-b border-[#E5EBFA] p-5 pb-4">
            <DialogTitle className="text-foreground">New pipeline</DialogTitle>
            <DialogDescription className="text-neutral-600">Start from a template to save time, or build your own from scratch. You can rename and change every stage afterwards.</DialogDescription>
          </DialogHeader>
          <form action={formAction} className="flex min-h-0 flex-col">
            <div className="max-h-[56vh] space-y-4 overflow-y-auto p-5">
              {!state.ok && state.message && (
                <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-xs text-red-800"><AlertDescription>{state.message}</AlertDescription></Alert>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="p-name" className="text-xs font-semibold text-neutral-700">Pipeline name</Label>
                <Input id="p-name" name="name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Admissions pipeline" className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground" />
                {!state.ok && state.fieldErrors?.name && <p className="text-[11px] text-red-600">{state.fieldErrors.name[0]}</p>}
              </div>
              <input type="hidden" name="templateId" value={templateId} />
              <fieldset className="space-y-2">
                <legend className="mb-1 text-xs font-semibold text-neutral-700">Start from</legend>
                <div role="radiogroup" aria-label="Template" className="grid gap-2 sm:grid-cols-2">
                  <button type="button" role="radio" aria-checked={templateId === BLANK} onClick={() => choose(BLANK)} className={`rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand ${templateId === BLANK ? "border-brand bg-brand-50" : "border-[#DCE3F5] bg-white hover:border-brand-200"}`}>
                    <span className="flex items-center gap-1.5 text-sm font-bold text-foreground"><Sparkles className="size-3.5 text-brand" />Start from scratch</span>
                    <span className="mt-1 block text-xs text-neutral-500">One &ldquo;New&rdquo; stage. Add your own stages next.</span>
                  </button>
                  {templates.map((template) => (
                    <button key={template.id} type="button" role="radio" aria-checked={templateId === template.id} onClick={() => choose(template.id)} className={`rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand ${templateId === template.id ? "border-brand bg-brand-50" : "border-[#DCE3F5] bg-white hover:border-brand-200"}`}>
                      <span className="flex items-center justify-between gap-2 text-sm font-bold text-foreground">
                        <span className="truncate">{template.name}</span>
                        {!template.builtIn && <span className="shrink-0 rounded-full bg-[#ECF1FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-600">Yours</span>}
                      </span>
                      <span className="mt-1 line-clamp-2 block text-xs text-neutral-500">{template.description || `${template.stages.length} stages`}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
              {chosen && (
                <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3">
                  <p className="mb-2 text-xs font-semibold text-neutral-700">{chosen.name}: {chosen.stages.length} stages</p>
                  <StageStrip stages={chosen.stages} max={12} />
                </div>
              )}
            </div>
            <DialogFooter className="border-t border-[#E5EBFA] bg-[#F8FAFF] p-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]">Cancel</Button>
              <Button type="submit" disabled={pending || !name.trim()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
                {pending ? <Loader2 className="size-4 animate-spin" /> : "Create pipeline"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
