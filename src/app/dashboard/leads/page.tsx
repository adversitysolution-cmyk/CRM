import Link from "next/link"
import type { Metadata } from "next"
import { Inbox, SearchX } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { listLeadsPage } from "@/lib/queries/leads"
import { listSourcesForOrg } from "@/lib/queries/sources"
import { listPipelinesForOrg } from "@/lib/queries/pipelines"
import { getAssignableMembersForOrg } from "@/lib/queries/calls"
import { listCampaignsForOrg } from "@/lib/queries/campaigns"
import { formatInZone } from "@/lib/timezone"
import { LeadsFilterBar } from "@/components/leads/filter-bar"
import { LeadsTable, type LeadRow } from "@/components/leads/leads-table"
import { AutoRefresh } from "@/components/leads/auto-refresh"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { classifyLeadHealth, type LeadHealth } from "@/lib/lead-health"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

export const metadata: Metadata = { title: "Leads" }

const PAGE_SIZE = 25

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  const canReassign = membership.role === "OWNER" || membership.role === "ADMIN"
  const params = await searchParams

  const q = typeof params.q === "string" ? params.q : undefined
  const source = typeof params.source === "string" ? params.source : undefined
  const pipeline = typeof params.pipeline === "string" ? params.pipeline : undefined
  const health = ["HOT", "WARM", "COLD", "STALE"].includes(String(params.health))
    ? params.health as LeadHealth
    : undefined
  const from = typeof params.from === "string" ? params.from : undefined
  const to = typeof params.to === "string" ? params.to : undefined
  const page = Math.max(1, Number(params.page) || 1)

  const filters = { q, source, pipeline, health, from, to }
  const hasFilters = !!(q || source || pipeline || health || from || to)

  const [{ leads, total }, sources, pipelines, assignableMembers, campaigns] = await Promise.all([
    listLeadsPage({ organizationId: organization.id, timeZone: organization.timezone, filters, page, pageSize: PAGE_SIZE }),
    listSourcesForOrg(organization.id),
    listPipelinesForOrg(organization.id),
    canReassign ? getAssignableMembersForOrg(organization.id) : Promise.resolve([]),
    canReassign ? listCampaignsForOrg(organization.id) : Promise.resolve([]),
  ])

  const now = new Date()
  const rows: LeadRow[] = leads.map((lead) => ({
    id: lead.id,
    receivedAtLabel: formatInZone(lead.receivedAt, organization.timezone),
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    sourceName: lead.sourceName,
    sourceType: lead.sourceType,
    data: lead.data as Record<string, unknown>,
    stage: lead.stage,
    pipelineName: lead.pipeline?.name ?? null,
    pipelineStage: lead.pipelineStage,
    assignedTo: lead.assignedTo,
    campaignId: lead.campaignId,
    health: (lead.pipelineStage
      ? lead.pipelineStage.isWonStage || lead.pipelineStage.isLostStage
      : ["CONVERTED", "NOT_INTERESTED", "LOST"].includes(lead.stage))
      ? null
      : classifyLeadHealth({
          receivedAt: lead.receivedAt,
          lastContactedAt: lead.lastContactedAt,
          nextFollowUpAt: lead.nextFollowUpAt,
          stageEnteredAt: lead.stageChanges[0]?.createdAt ?? lead.receivedAt,
        }, now).health,
  }))

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const end = Math.min(total, page * PAGE_SIZE)

  return (
    <div className="space-y-6">
      <AutoRefresh intervalMs={10_000} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">Leads Pipeline</h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Real-time lead inbox, pipeline stage, and telecaller assignment across all connected channels.
          </p>
        </div>
        {canReassign && (
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/calls/reports"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D5CD] bg-white px-3 py-2 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#F2EFE9] transition-colors"
            >
              Call reports
            </Link>
          </div>
        )}
      </div>

      <LeadsFilterBar
        sources={sources.map((s) => ({ id: s.id, name: s.name }))}
        pipelines={pipelines.map((p) => ({ id: p.id, name: p.name }))}
      />

      {rows.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="No leads match these filters"
            description="Try widening the date range or clearing the search."
            action={
              <Button asChild variant="outline" className="rounded-xl border-[#D8D5CD] hover:bg-[#FAF8F5]">
                <Link href="/dashboard/leads">Reset filters</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Inbox}
            title="No leads yet"
            description="Connect a lead source to start receiving leads."
            action={
              <Button asChild className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800">
                <Link href="/dashboard/sources">Go to sources</Link>
              </Button>
            }
          />
        )
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs">
            <LeadsTable
              leads={rows}
              canReassign={canReassign}
              assignees={assignableMembers.map((m) => ({ id: m.userId, name: m.user.name, title: m.title }))}
              campaigns={campaigns.map((c) => ({ id: c.id, name: c.name }))}
            />
          </div>
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-muted-foreground text-sm">
              Showing {start}-{end} of {total}
            </p>
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href={buildPageHref(params, Math.max(1, page - 1))}
                    aria-disabled={page <= 1}
                  />
                </PaginationItem>
                <PaginationItem>
                  <PaginationLink isActive>{page}</PaginationLink>
                </PaginationItem>
                <PaginationItem>
                  <span className="text-muted-foreground px-2 text-sm">of {totalPages}</span>
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    href={buildPageHref(params, Math.min(totalPages, page + 1))}
                    aria-disabled={page >= totalPages}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </>
      )}
    </div>
  )
}

function buildPageHref(
  params: Record<string, string | string[] | undefined>,
  page: number
): string {
  const usp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (key === "page") continue
    if (typeof value === "string") usp.set(key, value)
  }
  usp.set("page", String(page))
  return `/dashboard/leads?${usp.toString()}`
}
