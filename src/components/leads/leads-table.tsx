"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { MoreHorizontal, Trash2, ArrowUpRight } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import { StageBadge } from "@/components/calls/stage-badge"
import { ReassignLeadForm } from "@/components/calls/reassign-lead-form"
import { LeadCampaignPicker } from "@/components/campaigns/lead-campaign-picker"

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
  assignedTo: { id: string; name: string } | null
  campaignId: string | null
}

export function LeadsTable({
  leads,
  canReassign,
  telecallers,
  campaigns,
}: {
  leads: LeadRow[]
  canReassign: boolean
  telecallers: { id: string; name: string }[]
  campaigns: { id: string; name: string }[]
}) {
  const router = useRouter()
  const [pendingDelete, setPendingDelete] = React.useState<LeadRow | null>(null)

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

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Received</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead>Assigned to</TableHead>
            <TableHead>Campaign</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TableRow key={lead.id}>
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
              <TableCell>
                <StageBadge stage={lead.stage} />
              </TableCell>
              <TableCell>
                {canReassign && telecallers.length > 0 ? (
                  <ReassignLeadForm leadId={lead.id} currentAssigneeId={lead.assignedTo?.id ?? null} telecallers={telecallers} />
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
