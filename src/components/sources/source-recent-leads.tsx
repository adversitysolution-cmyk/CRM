import type { Lead } from "@prisma/client"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/empty-state"
import { Inbox } from "lucide-react"
import { formatInZone } from "@/lib/timezone"

export function SourceRecentLeads({ leads, timeZone }: { leads: Lead[]; timeZone: string }) {
  if (leads.length === 0) {
    return <EmptyState icon={Inbox} title="No leads from this source yet" />
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Received</TableHead>
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Phone</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {leads.map((lead) => (
          <TableRow key={lead.id}>
            <TableCell className="text-muted-foreground text-sm">
              {formatInZone(lead.receivedAt, timeZone)}
            </TableCell>
            <TableCell>{lead.name ?? "—"}</TableCell>
            <TableCell>{lead.email ?? "—"}</TableCell>
            <TableCell>{lead.phone ?? "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
