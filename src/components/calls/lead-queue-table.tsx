import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PipelineStageBadge } from "@/components/calls/pipeline-stage-badge"
import { LeadHealthBadge } from "@/components/calls/lead-health-badge"
import { InterestBadge } from "@/components/leads/interest-badge"
import { formatDistanceToNow } from "date-fns"
import type { LeadHealth } from "@/lib/lead-health"

export type QueueLeadRow = {
  id: string
  name: string | null
  email: string | null
  phone: string | null
  sourceName: string
  stage: string
  pipelineName: string | null
  pipelineStage: { name: string; color: string } | null
  receivedAt: Date
  nextFollowUpAt: Date | null
  health: LeadHealth
  healthReason: string
  score: number
  interestLevel?: "INTERESTED" | "VERY_INTERESTED" | null
  interestReason?: string | null
}

/**
 * The telecaller's queue as a proper table — the card-grid this replaced
 * fell apart past a handful of leads (nothing to scan, no columns to sort
 * by eye). One column set works for all three tabs; showFollowUp swaps the
 * last column between "received" and "follow-up due" since that's the one
 * thing each tab actually cares about differently.
 */
export function LeadQueueTable({
  leads,
  showFollowUp = false,
  emptyText,
}: {
  leads: QueueLeadRow[]
  showFollowUp?: boolean
  emptyText: string
}) {
  if (leads.length === 0) {
    return (
      <div className="rounded-2xl border border-[#DCE3F5] bg-white p-8 text-center">
        <p className="text-sm text-neutral-500">{emptyText}</p>
      </div>
    )
  }

  const now = new Date()

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Health</TableHead>
            <TableHead>Score</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead>{showFollowUp ? "Follow-up due" : "Received"}</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => {
            const overdue = showFollowUp && lead.nextFollowUpAt !== null && lead.nextFollowUpAt <= now
            return (
              <TableRow key={lead.id} className={lead.interestLevel === "VERY_INTERESTED" ? "bg-red-50/60" : overdue ? "bg-red-50/40" : undefined}>
                <TableCell>
                  <Link
                    href={`/dashboard/calls/${lead.id}`}
                    className="inline-flex items-center gap-1 font-medium hover:underline underline-offset-2"
                  >
                    {lead.name ?? "Unnamed lead"}
                    <ArrowUpRight className="size-3 text-muted-foreground" />
                  </Link>
                  <InterestBadge level={lead.interestLevel} reason={lead.interestReason} className="ml-2" />
                </TableCell>
                <TableCell>
                  <LeadHealthBadge health={lead.health} reason={lead.healthReason} />
                </TableCell>
                <TableCell className="text-xs font-semibold text-neutral-700">{lead.score}</TableCell>
                <TableCell className="text-xs text-neutral-600">
                  {lead.phone ?? lead.email ?? "—"}
                </TableCell>
                <TableCell className="text-xs text-neutral-600">{lead.sourceName}</TableCell>
                <TableCell>
                  <PipelineStageBadge stage={lead.pipelineStage} legacyStage={lead.stage} />
                </TableCell>
                <TableCell className={`text-xs whitespace-nowrap ${overdue ? "font-semibold text-red-600" : "text-neutral-600"}`}>
                  {showFollowUp
                    ? lead.nextFollowUpAt
                      ? `${overdue ? "Overdue — " : ""}${formatDistanceToNow(lead.nextFollowUpAt, { addSuffix: true })}`
                      : "—"
                    : formatDistanceToNow(lead.receivedAt, { addSuffix: true })}
                </TableCell>
                <TableCell>
                  <Link
                    href={`/dashboard/calls/${lead.id}`}
                    className="inline-flex h-8 items-center rounded-lg border border-[#C7D1EE] bg-white px-3 text-[11px] font-semibold text-neutral-800 hover:bg-[#E9EFFF] transition-colors"
                  >
                    Open
                  </Link>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
