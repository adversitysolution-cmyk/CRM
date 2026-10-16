"use client"

import * as React from "react"
import { toast } from "sonner"
import { BookmarkPlus, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { savePipelineAsTemplate } from "@/actions/pipeline-templates"

/** Keeps this pipeline's stages as a template, so the same layout can start new pipelines later. */
export function SaveAsTemplateButton({ pipelineId, defaultName }: { pipelineId: string; defaultName: string }) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState(defaultName)
  const [description, setDescription] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true); setError(null)
    try {
      const result = await savePipelineAsTemplate(pipelineId, name, description)
      if (!result.ok) { setError(result.message ?? "Could not save the template"); return }
      toast.success("Saved. You will find it under Pipelines, then Templates.")
      setOpen(false)
    } catch {
      setError("Could not reach the server. Nothing was saved. Please try again.")
    } finally { setSaving(false) }
  }
  return (
    <>
      <Button type="button" variant="outline" onClick={() => { setName(defaultName); setDescription(""); setError(null); setOpen(true) }} className="h-9 rounded-xl border-[#C7D1EE] text-xs font-semibold"><BookmarkPlus className="mr-1.5 size-3.5" />Save as template</Button>
      <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next) }}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader><DialogTitle>Save as template</DialogTitle><DialogDescription>Keeps this pipeline&rsquo;s stages so you or your team can start new pipelines from them. Leads are not copied.</DialogDescription></DialogHeader>
          <form onSubmit={(event) => void submit(event)} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="st-name">Template name</Label><Input id="st-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required className="h-10 rounded-xl" /></div>
            <div className="space-y-1.5"><Label htmlFor="st-desc">Short description <span className="font-normal text-neutral-500">(optional)</span></Label><Input id="st-desc" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={240} className="h-10 rounded-xl" /></div>
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving} className="rounded-xl text-xs font-semibold">Cancel</Button>
              <Button type="submit" disabled={saving || name.trim().length < 2} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{saving ? <Loader2 className="size-4 animate-spin" /> : "Save template"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
