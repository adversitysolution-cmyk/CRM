import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { PhoneCall, Clock } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getCallQueue } from "@/lib/queries/calls"
import { LEAD_STAGES } from "@/lib/lead-stage"
import { StageBadge } from "@/components/calls/stage-badge"
import { QueueFilterBar } from "@/components/calls/queue-filter-bar"
import { EmptyState } from "@/components/empty-state"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDistanceToNow } from "date-fns"
import type { LeadStage } from "@prisma/client"

export const metadata: Metadata = { title: "My Calls" }

const PAGE_SIZE = 25

/** This is the telecaller's own workspace — everyone else manages leads (stage, assignment) from /dashboard/leads. */
export default async function CallsQueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { organization, user, membership } = await requireOrg()
  if (membership.role !== "TELECALLER") redirect("/dashboard/leads")

  const params = await searchParams
  const stageParam = typeof params.stage === "string" ? params.stage : undefined
  const dueOnly = params.due === "1"
  const page = Math.max(1, Number(params.page) || 1)

  const { leads, total } = await getCallQueue(
    organization.id,
    {
      telecallerId: user.id,
      stage: stageParam && LEAD_STAGES.includes(stageParam as LeadStage) ? (stageParam as LeadStage) : null,
      dueFollowUpsOnly: dueOnly,
    },
    { page, pageSize: PAGE_SIZE }
  )

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">My Call Queue</h1>
        <p className="mt-1 text-xs sm:text-sm text-neutral-600">
          Leads assigned to you. Log every call so follow-ups stay on track.
        </p>
      </div>

      <QueueFilterBar telecallers={[]} showTelecallerFilter={false} />

      {leads.length === 0 ? (
        <EmptyState
          icon={PhoneCall}
          title="No leads in this queue"
          description="You're all caught up. New leads are assigned to you automatically as they come in."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-[#ECE9E2] bg-[#FAF8F5] hover:bg-transparent">
                <TableHead className="text-xs font-semibold text-neutral-700">Lead</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Source</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Stage</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Next follow-up</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Received</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leads.map((lead) => (
                <TableRow key={lead.id} className="border-b border-[#F0EDE6] hover:bg-[#FAF8F5]">
                  <TableCell>
                    <Link href={`/dashboard/calls/${lead.id}`} className="block">
                      <span className="text-xs font-semibold text-neutral-900">{lead.name ?? "Unnamed lead"}</span>
                      <span className="block text-[11px] text-neutral-500 font-mono">
                        {lead.email ?? "Contact via Call button"}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-medium text-neutral-700">
                      {lead.sourceName}
                    </span>
                  </TableCell>
                  <TableCell>
                    <StageBadge stage={lead.stage} />
                  </TableCell>
                  <TableCell className="text-[11px] text-neutral-600">
                    {lead.nextFollowUpAt ? (
                      <span className="flex items-center gap-1">
                        <Clock className="size-3" />
                        {formatDistanceToNow(lead.nextFollowUpAt, { addSuffix: true })}
                      </span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-[11px] font-mono text-neutral-500">
                    {formatDistanceToNow(lead.receivedAt, { addSuffix: true })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 text-xs text-neutral-600">
          {Array.from({ length: totalPages }).map((_, i) => (
            <Link
              key={i}
              href={`?${new URLSearchParams({ ...(stageParam ? { stage: stageParam } : {}), page: String(i + 1) })}`}
              className={`flex size-7 items-center justify-center rounded-lg border ${
                page === i + 1 ? "border-neutral-900 bg-neutral-900 text-white" : "border-[#E2DFD8] hover:bg-[#F4F1EB]"
              }`}
            >
              {i + 1}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
