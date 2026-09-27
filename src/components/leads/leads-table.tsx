"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { MoreHorizontal, Trash2, ArrowUpRight, UserPlus, Loader2 } from "lucide-react"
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
import { LeadCampaignPicker } from "@/components/campaigns/lead-campaign-picker"
import { LeadHealthBadge } from "@/components/calls/lead-health-badge"
import type { LeadHealth } from "@/lib/lead-health"

export type LeadRow = {
  id: string
  receivedAtLabel: string
  name: string | null
  email: string | null
  phone: string | null
  sourceName: string
  sourceType: string
  data: Record<string, unknown>
  stage: string
  pipelineName: string | null
  pipelineStage: { name: string; color: string; isWonStage?: boolean; isLostStage?: boolean } | null
  assignedTo: { id: string; name: string } | null
  campaignId: string | null
  health: LeadHealth | null
}

export function LeadsTable({
  leads,
  canReassign,
  assignees,
  campaigns,
}: {
  leads: LeadRow[]
  canReassign: boolean
  assignees: { id: string; name: string; title: string | null }[]
  campaigns: { id: string; name: string }[]
}) {
  const router = useRouter()
  const [pendingDelete, setPendingDelete] = React.useState<LeadRow | null>(null)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [bulkAssignee, setBulkAssignee] = React.useState("")
  const [bulkPending, setBulkPending] = React.useState(false)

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
        <div className="flex flex-wrap items-center gap-3 border-b border-[#ECE9E2] bg-[#FAF8F5] px-4 py-3">
          <span className="text-xs font-semibold text-neutral-700">
            {selected.size} lead{selected.size === 1 ? "" : "s"} selected
          </span>
          <Select value={bulkAssignee} onValueChange={setBulkAssignee} disabled={bulkPending}>
            <SelectTrigger className="h-9 w-56 rounded-xl border-[#D8D5CD] bg-white text-xs">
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
            className="h-9 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
          >
            {bulkPending ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : <UserPlus className="size-3.5 mr-1.5" />}
            Assign
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={bulkPending}
            onClick={() => setSelected(new Set())}
            className="h-9 rounded-xl text-xs text-neutral-600 hover:bg-[#F2EFE9]"
          >
            Clear
          </Button>
        </div>
      )}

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
            <TableHead>Source</TableHead>
            <TableHead>Pipeline</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead>Health</TableHead>
            <TableHead>Assigned to</TableHead>
            <TableHead>Campaign</TableHead>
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
              </TableCell>
              <TableCell>{lead.email ?? "—"}</TableCell>
              <TableCell>{lead.phone ?? "—"}</TableCell>
              <TableCell>
                <Badge variant="secondary">{lead.sourceType.replace(/_/g, " ")}</Badge>
              </TableCell>
              <TableCell className="text-xs text-neutral-600">{lead.pipelineName ?? "—"}</TableCell>
              <TableCell>
                <PipelineStageBadge stage={lead.pipelineStage} legacyStage={lead.stage} />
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
                {canReassign ? (
                  <LeadCampaignPicker leadId={lead.id} currentCampaignId={lead.campaignId} campaigns={campaigns} />
                ) : (
                  <span className="text-xs text-neutral-500">
                    {campaigns.find((c) => c.id === lead.campaignId)?.name ?? "—"}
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
