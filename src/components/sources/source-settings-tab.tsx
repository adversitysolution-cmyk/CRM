"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useActionState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { updateSource, toggleSource, deleteSource, setSourcePipeline, setSourceDefaultAssignee } from "@/actions/sources"
import type { ActionResult } from "@/actions/auth"

const initialState: ActionResult = { ok: false }

export function SourceSettingsTab({
  sourceId,
  name,
  active,
  pipelines,
  currentPipelineId,
  members,
  currentDefaultAssigneeId,
}: {
  sourceId: string
  name: string
  active: boolean
  pipelines: { id: string; name: string; isDefault: boolean }[]
  currentPipelineId: string | null
  members: { id: string; name: string }[]
  currentDefaultAssigneeId: string | null
}) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(updateSource, initialState)
  const [confirmText, setConfirmText] = React.useState("")
  const [isPaused, setIsPaused] = React.useState(!active)
  const defaultPipelineId = pipelines.find((p) => p.isDefault)?.id ?? pipelines[0]?.id ?? ""
  const [pipelineId, setPipelineId] = React.useState(currentPipelineId ?? defaultPipelineId)
  const [pipelinePending, setPipelinePending] = React.useState(false)
  const [assigneeId, setAssigneeId] = React.useState(currentDefaultAssigneeId ?? "unassigned")
  const [assigneePending, setAssigneePending] = React.useState(false)

  async function handleAssigneeChange(value: string) {
    setAssigneeId(value)
    setAssigneePending(true)
    const result = await setSourceDefaultAssignee(sourceId, value === "unassigned" ? null : value)
    setAssigneePending(false)
    if (!result.ok) {
      setAssigneeId(currentDefaultAssigneeId ?? "unassigned")
      toast.error(result.message ?? "Could not update default assignee")
    } else {
      toast.success("Default assignee updated")
      router.refresh()
    }
  }

  async function handleToggle(checked: boolean) {
    setIsPaused(!checked)
    const result = await toggleSource(sourceId, checked)
    if (!result.ok) {
      setIsPaused(active)
      toast.error(result.message ?? "Could not update source")
    } else {
      router.refresh()
    }
  }

  async function handlePipelineChange(value: string) {
    setPipelineId(value)
    setPipelinePending(true)
    const result = await setSourcePipeline(sourceId, value)
    setPipelinePending(false)
    if (!result.ok) {
      setPipelineId(currentPipelineId ?? defaultPipelineId)
      toast.error(result.message ?? "Could not update pipeline")
    } else {
      toast.success("Pipeline updated")
      router.refresh()
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rename</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="flex items-end gap-2">
            <input type="hidden" name="id" value={sourceId} />
            <div className="flex-1 space-y-2">
              <Label htmlFor="name">Source name</Label>
              <Input id="name" name="name" defaultValue={name} required />
              {!state.ok && state.fieldErrors?.name && (
                <p className="text-destructive text-sm">{state.fieldErrors.name[0]}</p>
              )}
            </div>
            <Button type="submit" disabled={pending}>
              Save
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pipeline</CardTitle>
          <CardDescription>
            New leads from this source land in this pipeline&apos;s entry stage. Leads already
            received keep the pipeline they were assigned at the time.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={pipelineId} onValueChange={handlePipelineChange} disabled={pipelinePending}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Choose a pipeline" />
            </SelectTrigger>
            <SelectContent>
              {pipelines.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                  {p.isDefault ? " (default)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Default assignee</CardTitle>
          <CardDescription>
            Every new lead from this source is assigned to this person immediately, instead of landing
            unassigned. Leads already received are untouched.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={assigneeId} onValueChange={handleAssigneeChange} disabled={assigneePending}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Unassigned" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Status</CardTitle>
          <CardDescription>
            Pausing rejects new leads with a 403 until you resume.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-3">
          <Switch checked={!isPaused} onCheckedChange={handleToggle} />
          <span className="text-sm">{isPaused ? "Paused" : "Active"}</span>
        </CardContent>
      </Card>

      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="text-destructive text-base">Delete source</CardTitle>
          <CardDescription>Leads already collected are kept; only the source is removed.</CardDescription>
        </CardHeader>
        <CardContent>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive">Delete source</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Type <span className="font-mono font-semibold">{name}</span> to confirm. Its
                  leads will stay in LeadHub with no source attached.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <Input
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder={name}
              />
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmText("")}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  disabled={confirmText !== name}
                  onClick={() => deleteSource(sourceId)}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  )
}
