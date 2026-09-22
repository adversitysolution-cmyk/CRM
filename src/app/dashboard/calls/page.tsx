import Link from "next/link"
import type { Metadata } from "next"
import { PhoneCall, Clock } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getCallQueue, getTelecallersForOrg, getUnassignedLeadCount } from "@/lib/queries/calls"
import { LEAD_STAGES } from "@/lib/lead-stage"
import { StageBadge } from "@/components/calls/stage-badge"
import { QueueFilterBar } from "@/components/calls/queue-filter-bar"
import { AssignUnassignedButton } from "@/components/calls/assign-unassigned-button"
import { EmptyState } from "@/components/empty-state"
import { maskPhone } from "@/lib/mask"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDistanceToNow } from "date-fns"
import type { LeadStage } from "@prisma/client"

export const metadata: Metadata = { title: "Call Center" }

const PAGE_SIZE = 25

export default async function CallsQueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { organization, user, membership } = await requireOrg()
  const params = await searchParams
  const isTelecaller = membership.role === "TELECALLER"
  const canSeeAll = !isTelecaller

  const stageParam = typeof params.stage === "string" ? params.stage : undefined
  const telecallerParam = typeof params.telecaller === "string" ? params.telecaller : undefined
  const dueOnly = params.due === "1"
  const page = Math.max(1, Number(params.page) || 1)

  const telecallerId = isTelecaller ? user.id : telecallerParam || null

  const [{ leads, total }, telecallers, unassignedCount] = await Promise.all([
    getCallQueue(
      organization.id,
      {
        telecallerId,
        stage: stageParam && LEAD_STAGES.includes(stageParam as LeadStage) ? (stageParam as LeadStage) : null,
        dueFollowUpsOnly: dueOnly,
      },
      { page, pageSize: PAGE_SIZE }
    ),
    canSeeAll ? getTelecallersForOrg(organization.id) : Promise.resolve([]),
    canSeeAll ? getUnassignedLeadCount(organization.id) : Promise.resolve(0),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">
            {isTelecaller ? "My Call Queue" : "Call Center"}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-neutral-600">
            {isTelecaller
              ? "Leads assigned to you. Log every call so follow-ups stay on track."
              : "Every lead across your team's telecallers, with live pipeline stage."}
          </p>
        </div>
        {canSeeAll && (
          <div className="flex items-center gap-2">
            <AssignUnassignedButton count={unassignedCount} />
            <Link
              href="/dashboard/calls/reports"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D5CD] bg-white px-3 py-2 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#F2EFE9] transition-colors"
            >
              Performance reports
            </Link>
          </div>
        )}
      </div>

      <QueueFilterBar
        telecallers={telecallers.map((t) => ({ id: t.userId, name: t.user.name }))}
        showTelecallerFilter={canSeeAll}
      />

      {leads.length === 0 ? (
        <EmptyState
          icon={PhoneCall}
          title="No leads in this queue"
          description={
            isTelecaller
              ? "You're all caught up. New leads are assigned to you automatically as they come in."
              : "No leads match these filters yet."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-[#ECE9E2] bg-[#FAF8F5] hover:bg-transparent">
                <TableHead className="text-xs font-semibold text-neutral-700">Lead</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Source</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Stage</TableHead>
                {canSeeAll && <TableHead className="text-xs font-semibold text-neutral-700">Assigned to</TableHead>}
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
                        {lead.phone
                          ? isTelecaller
                            ? maskPhone(lead.phone)
                            : lead.phone
                          : (lead.email ?? "No contact info")}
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
                  {canSeeAll && (
                    <TableCell className="text-xs text-neutral-700">
                      {lead.assignedTo?.name ?? <span className="text-neutral-400">Unassigned</span>}
                    </TableCell>
                  )}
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
              href={`?${new URLSearchParams({ ...(stageParam ? { stage: stageParam } : {}), ...(telecallerParam ? { telecaller: telecallerParam } : {}), page: String(i + 1) })}`}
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
