"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { MoreHorizontal, Trash2 } from "lucide-react"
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
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { deleteLead } from "@/actions/leads"

export type LeadRow = {
  id: string
  receivedAtLabel: string
  name: string | null
  email: string | null
  phone: string | null
  sourceName: string
  sourceType: string
  data: Record<string, unknown>
}

export function LeadsTable({ leads }: { leads: LeadRow[] }) {
  const router = useRouter()
  const [detail, setDetail] = React.useState<LeadRow | null>(null)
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
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TableRow key={lead.id}>
              <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                {lead.receivedAtLabel}
              </TableCell>
              <TableCell>{lead.name ?? "—"}</TableCell>
              <TableCell>{lead.email ?? "—"}</TableCell>
              <TableCell>{lead.phone ?? "—"}</TableCell>
              <TableCell>
                <Badge variant="secondary">{lead.sourceType.replace(/_/g, " ")}</Badge>
              </TableCell>
              <TableCell>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="size-8">
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setDetail(lead)}>
                      View details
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

      <Sheet open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Lead details</SheetTitle>
          </SheetHeader>
          {detail && (
            <div className="space-y-4 overflow-y-auto px-4 pb-4 text-sm">
              <DetailRow label="Name" value={detail.name} />
              <DetailRow label="Email" value={detail.email} />
              <DetailRow label="Phone" value={detail.phone} />
              <DetailRow label="Source" value={detail.sourceName} />
              <DetailRow label="Received" value={detail.receivedAtLabel} />
              {Object.entries(detail.data).map(([key, value]) => (
                <DetailRow key={key} label={key} value={String(value)} />
              ))}
              <DetailRow label="Lead ID" value={detail.id} />
            </div>
          )}
        </SheetContent>
      </Sheet>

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

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="border-b pb-2">
      <p className="text-muted-foreground text-xs uppercase tracking-wide">{label}</p>
      <p className="break-words">{value || "—"}</p>
    </div>
  )
}
