"use client"

import type { CustomFieldTypeName } from "@/lib/custom-fields"
import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Loader2, Workflow } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { pushLeadsToPipeline, type PushLeadsResult } from "@/actions/lead-routing"
import { navigationStore } from "@/lib/navigation-store"

export type PipelineChoice = { id: string; name: string; stages: { id: string; name: string; isEntryStage: boolean }[] }
export type PushScope =
  | { kind: "ids"; ids: string[] }
  | { kind: "waiting"; filters: { q?: string; source?: string; health?: "HOT" | "WARM" | "COLD" | "STALE"; followUp?: boolean; from?: string; to?: string; product?: string; custom?: { key: string; type: CustomFieldTypeName; value: string } } }

const selectClass = "h-10 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-60"

/** Chooses where waiting leads should go, then adds them. Leads already in a pipeline are skipped. */
export function PushToPipelineDialog({ open, onOpenChange, pipelines, count, scope, onDone }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  pipelines: PipelineChoice[]
  count: number
  scope: PushScope
  onDone: () => void
}) {
  const [pipelineId, setPipelineId] = React.useState(pipelines[0]?.id ?? "")
  const pipeline = pipelines.find((item) => item.id === pipelineId)
  const entryId = pipeline?.stages.find((stage) => stage.isEntryStage)?.id ?? pipeline?.stages[0]?.id ?? ""
  const [stageId, setStageId] = React.useState(entryId)
  const [working, setWorking] = React.useState(false)
  const [done, setDone] = React.useState(0)
  React.useEffect(() => { setStageId(entryId) }, [entryId])
  React.useEffect(() => { if (!pipelineId && pipelines[0]) setPipelineId(pipelines[0].id) }, [pipelines, pipelineId])

  async function submit() {
    if (!pipeline || !stageId || working) return
    setWorking(true)
    setDone(0)
    const total: PushLeadsResult = { pushed: 0, skipped: 0, failed: 0, remaining: 0, firstError: null }
    try {
      // Large groups are added in batches, so the screen can show progress and nothing times out.
      for (let round = 0; round < 60; round++) {
        const result = await pushLeadsToPipeline({ pipelineId: pipeline.id, stageId, scope })
        if (!result.ok || !result.data) { toast.error(result.ok ? "Could not add the leads" : result.message ?? "Could not add the leads"); break }
        total.pushed += result.data.pushed; total.skipped += result.data.skipped; total.failed += result.data.failed
        total.firstError ??= result.data.firstError
        total.remaining = result.data.remaining
        setDone(total.pushed)
        if (scope.kind === "ids" || result.data.remaining === 0 || result.data.pushed === 0) break
      }
      if (total.pushed) toast.success(`${total.pushed} lead${total.pushed === 1 ? "" : "s"} added to ${pipeline.name}`)
      if (total.failed) toast.warning(`${total.failed} could not be added: ${total.firstError}`)
      else if (!total.pushed && total.skipped) toast.info("Those leads are already in a pipeline.")
      if (total.pushed) { onOpenChange(false); onDone() }
    } catch {
      toast.error("Could not reach the server. Nothing was changed. Please try again.")
    } finally {
      setWorking(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!working) onOpenChange(next) }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add {count} lead{count === 1 ? "" : "s"} to a pipeline</DialogTitle>
          <DialogDescription>Choose where they should go. Leads that are already in a pipeline are left where they are.</DialogDescription>
        </DialogHeader>
        {pipelines.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] p-5 text-center">
            <Workflow className="mx-auto size-7 text-brand-200" />
            <p className="mt-2 text-sm font-semibold text-foreground">You have no pipeline yet</p>
            <p className="mt-1 text-xs text-neutral-500">Create one first, from a template or from scratch, then come back.</p>
            <Button asChild className="mt-3 rounded-xl bg-brand text-white hover:bg-brand-700"><Link href="/dashboard/pipelines" onClick={() => navigationStore.set("/dashboard/pipelines")}>Go to pipelines</Link></Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="push-pipeline">Pipeline</Label>
              <select id="push-pipeline" value={pipelineId} onChange={(event) => setPipelineId(event.target.value)} disabled={working} className={selectClass}>
                {pipelines.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="push-stage">Start in this stage</Label>
              <select id="push-stage" value={stageId} onChange={(event) => setStageId(event.target.value)} disabled={working || !pipeline?.stages.length} className={selectClass}>
                {pipeline?.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}{stage.isEntryStage ? " (first stage)" : ""}</option>)}
              </select>
              <p className="text-xs leading-5 text-neutral-500">Whatever that stage does when a lead enters it, such as handing the lead to a telecaller or team, happens for each lead.</p>
            </div>
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={working} className="rounded-xl">Cancel</Button>
          <Button type="button" onClick={() => void submit()} disabled={!pipeline || !stageId || working} className="rounded-xl bg-brand text-white hover:bg-brand-700">
            {working ? <><Loader2 className="mr-1.5 size-4 animate-spin" />Adding{done ? ` (${done})` : ""}…</> : `Add ${count} lead${count === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
