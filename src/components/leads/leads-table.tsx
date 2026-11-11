"use client"

import { InterestBadge } from "@/components/leads/interest-badge"
import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { MoreHorizontal, Trash2, ArrowUpRight, UserPlus, Loader2, Workflow } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { deleteLead } from "@/actions/leads"
import { bulkAssignLeads } from "@/actions/calls"
import { PipelineStageBadge } from "@/components/calls/pipeline-stage-badge"
import { ReassignLeadForm } from "@/components/calls/reassign-lead-form"
import { LeadHealthBadge } from "@/components/calls/lead-health-badge"
import { displayCustomValue, type CustomFieldDef } from "@/lib/custom-fields"
import type { LeadHealth } from "@/lib/lead-health"
import { PushToPipelineDialog, type PipelineChoice, type PushScope } from "@/components/leads/push-to-pipeline-dialog"

export type LeadRow = {
  id: string
  receivedAtLabel: string
  name: string | null
  email: string | null
  phone: string | null
  sourceName: string
  sourceType: string
  data: Record<string, unknown>
  customValues: Record<string, unknown>
  stage: string
  needsFollowUp?: boolean
  interestLevel?: "INTERESTED" | "VERY_INTERESTED" | null
  interestReason?: string | null
  pipelineName: string | null
  pipelineStage: { name: string; color: string; isWonStage?: boolean; isLostStage?: boolean } | null
  assignedTo: { id: string; name: string } | null
  health: LeadHealth | null
}

export function LeadsTable({
  leads,
  canReassign,
  assignees,
  pipelines = [],
  fields = [],
  waitingTotal = null,
  waitingFilters = {},
}: {
  leads: LeadRow[]
  canReassign: boolean
  assignees: { id: string; name: string; title: string | null }[]
  pipelines?: PipelineChoice[]
  /** The first few extra details, shown as columns. */
  fields?: CustomFieldDef[]
  /** How many waiting leads match the current filter, when the Waiting view is open. */
  waitingTotal?: number | null
  waitingFilters?: Extract<PushScope, { kind: "waiting" }>["filters"]
}) {
  const router = useRouter()
  const [pendingDelete, setPendingDelete] = React.useState<LeadRow | null>(null)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [bulkAssignee, setBulkAssignee] = React.useState("")
  const [bulkPending, setBulkPending] = React.useState(false)
  const [pushOpen, setPushOpen] = React.useState(false)
  const [allWaiting, setAllWaiting] = React.useState(false)

  // A prior selection could reference leads no longer on this page (filter/page changed) — drop those silently.
  React.useEffect(() => {
    setSelected((prev) => {
      const ids = new Set(leads.map((l) => l.id))
      const next = new Set([...prev].filter((id) => ids.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [leads])

  const allSelected = leads.length > 0 && leads.every((l) => selected.has(l.id))
  const someSelected = selected.size > 0
  const waitingSelected = leads.filter((l) => selected.has(l.id) && !l.pipelineName).length
  const canSelectEveryWaiting = waitingTotal !== null && waitingTotal > leads.length && allSelected && !allWaiting
  React.useEffect(() => { if (!someSelected) setAllWaiting(false) }, [someSelected])
  const pushCount = allWaiting && waitingTotal !== null ? waitingTotal : waitingSelected
  const pushScope: PushScope = allWaiting ? { kind: "waiting", filters: waitingFilters } : { kind: "ids", ids: [...selected] }

  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(leads.map((l) => l.id)) : new Set())
  }

  function toggleOne(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function handleDelete() {
    if (!pendingDelete) return
    const result = await deleteLead(pendingDelete.id)
    if (result.ok) {
      toast.success("Lead deleted")
      router.refresh()
    } else {
      toast.error(result.message ?? "Could not delete lead")
    }
    setPendingDelete(null)
  }

  async function handleBulkAssign() {
    if (!bulkAssignee || selected.size === 0) return
    setBulkPending(true)
    const result = await bulkAssignLeads([...selected], bulkAssignee)
    setBulkPending(false)
    if (result.ok) {
      toast.success(`Assigned ${result.data?.assigned ?? selected.size} lead(s)`)
      setSelected(new Set())
      setBulkAssignee("")
      router.refresh()
    } else {
      toast.error(result.message ?? "Could not assign leads")
    }
  }

  return (
    <>
      {canReassign && someSelected && (
        <div className="flex flex-wrap items-center gap-3 border-b border-[#E5EBFA] bg-[#F5F8FF] px-4 py-3">
          <span className="text-xs font-semibold text-neutral-700">
            {selected.size} lead{selected.size === 1 ? "" : "s"} selected
          </span>
          <Select value={bulkAssignee} onValueChange={setBulkAssignee} disabled={bulkPending}>
            <SelectTrigger className="h-9 w-56 rounded-xl border-[#C7D1EE] bg-white text-xs">
              <SelectValue placeholder="Assign to…" />
            </SelectTrigger>
            <SelectContent>
              {assignees.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                  {a.title ? ` — ${a.title}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            disabled={!bulkAssignee || bulkPending}
            onClick={handleBulkAssign}
            className="h-9 rounded-xl bg-brand text-white hover:bg-brand-700 text-xs font-semibold"
          >
            {bulkPending ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : <UserPlus className="size-3.5 mr-1.5" />}
            Assign
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={bulkPending || pushCount === 0}
            onClick={() => setPushOpen(true)}
            title={pushCount === 0 ? "These leads are already in a pipeline" : undefined}
            className="h-9 rounded-xl border-brand bg-white text-xs font-semibold text-brand hover:bg-brand-50"
          >
            <Workflow className="size-3.5 mr-1.5" />
            Add to pipeline{pushCount ? ` (${pushCount})` : ""}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={bulkPending}
            onClick={() => { setSelected(new Set()); setAllWaiting(false) }}
            className="h-9 rounded-xl text-xs text-neutral-600 hover:bg-[#E9EFFF]"
          >
            Clear
          </Button>
        </div>
      )}

      {canReassign && (canSelectEveryWaiting || allWaiting) && waitingTotal !== null && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b border-[#E5EBFA] bg-white px-4 py-2 text-xs text-neutral-700">
          {allWaiting ? (
            <>All {waitingTotal} waiting leads that match this view are selected.<button type="button" onClick={() => { setAllWaiting(false); setSelected(new Set()) }} className="font-semibold text-brand underline underline-offset-2">Clear selection</button></>
          ) : (
            <>All {leads.length} leads on this page are selected.<button type="button" onClick={() => setAllWaiting(true)} className="font-semibold text-brand underline underline-offset-2">Select all {waitingTotal} waiting leads</button></>
          )}
        </div>
      )}

      <PushToPipelineDialog
        open={pushOpen}
        onOpenChange={setPushOpen}
        pipelines={pipelines}
        count={pushCount}
        scope={pushScope}
        onDone={() => { setSelected(new Set()); setAllWaiting(false); router.refresh() }}
      />

      <Table>
        <TableHeader>
          <TableRow>
            {canReassign && (
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={(v) => toggleAll(v === true)}
                  aria-label="Select all leads on this page"
                />
              </TableHead>
            )}
            <TableHead>Received</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Phone</TableHead>
            {fields.map((field) => <TableHead key={field.key}>{field.label}</TableHead>)}
            <TableHead>Source</TableHead>
            <TableHead>Pipeline</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead>Health</TableHead>
            <TableHead>Assigned to</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TableRow key={lead.id} data-state={selected.has(lead.id) ? "selected" : undefined}>
              {canReassign && (
                <TableCell>
                  <Checkbox
                    checked={selected.has(lead.id)}
                    onCheckedChange={(v) => toggleOne(lead.id, v === true)}
                    aria-label={`Select ${lead.name ?? "lead"}`}
                  />
                </TableCell>
              )}
              <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                {lead.receivedAtLabel}
              </TableCell>
              <TableCell>
                <Link
                  href={`/dashboard/calls/${lead.id}`}
                  className="inline-flex items-center gap-1 font-medium hover:underline underline-offset-2"
                >
                  {lead.name ?? "—"}
                  <ArrowUpRight className="size-3 text-muted-foreground" />
                </Link>
                <InterestBadge level={lead.interestLevel} reason={lead.interestReason} className="ml-2" />
                {lead.needsFollowUp && (
                  <span title="A journey finished without a response. Assign a telecaller." className="ml-2 inline-flex rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Needs follow-up
                  </span>
                )}
              </TableCell>
              <TableCell>{lead.email ?? "—"}</TableCell>
              <TableCell>{lead.phone ?? "—"}</TableCell>
              {fields.map((field) => (
                <TableCell key={field.key} className="text-xs text-neutral-700">{displayCustomValue(field, lead.customValues[field.key]) || "—"}</TableCell>
              ))}
              <TableCell>
                <Badge variant="secondary">{lead.sourceType.replace(/_/g, " ")}</Badge>
              </TableCell>
              <TableCell className="text-xs text-neutral-600">
                {lead.pipelineName ?? <span className="text-xs text-neutral-400">Not in a pipeline</span>}
              </TableCell>
              <TableCell>
                {lead.pipelineName ? <PipelineStageBadge stage={lead.pipelineStage} legacyStage={lead.stage} /> : <span title="Not added to a pipeline yet" className="inline-flex rounded-md border border-[#DCE3F5] bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700">Waiting</span>}
              </TableCell>
              <TableCell>
                {lead.health ? (
                  <LeadHealthBadge health={lead.health} />
                ) : (
                  <span className="inline-flex rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[10px] font-semibold text-neutral-500">
                    Closed
                  </span>
                )}
              </TableCell>
              <TableCell>
                {canReassign && assignees.length > 0 ? (
                  <ReassignLeadForm leadId={lead.id} currentAssigneeId={lead.assignedTo?.id ?? null} assignees={assignees} />
                ) : (
                  <span className="text-xs text-neutral-600">
                    {lead.assignedTo?.name ?? <span className="text-neutral-400">Unassigned</span>}
                  </span>
                )}
              </TableCell>
              <TableCell>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="size-8">
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`/dashboard/calls/${lead.id}`}>View activity</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setPendingDelete(lead)}
                    >
                      <Trash2 className="size-4" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this lead?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes {pendingDelete?.name ?? pendingDelete?.email ?? "this lead"} from
              LeadHub. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
