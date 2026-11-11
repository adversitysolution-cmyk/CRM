import Link from "next/link"
import type { Metadata } from "next"
import { Inbox, SearchX } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { listLeadsPage } from "@/lib/queries/leads"
import { listSourcesForOrg } from "@/lib/queries/sources"
import { listPipelinesForOrg, listPipelinesWithStages } from "@/lib/queries/pipelines"
import { prisma } from "@/lib/db"
import { getAssignableMembersForOrg } from "@/lib/queries/calls"
import { formatInZone } from "@/lib/timezone"
import { listCustomFields } from "@/lib/queries/custom-fields"
import { listProductsForPicker } from "@/lib/queries/interests"
import { AddCustomerDialog } from "@/components/leads/add-customer-dialog"
import { LeadsFilterBar } from "@/components/leads/filter-bar"
import { LeadsTable, type LeadRow } from "@/components/leads/leads-table"
import { PageSizeSelect } from "@/components/leads/page-size-select"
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

const PAGE_SIZES = [10, 25, 50, 100]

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
  const followUp = params.followUp === "1"
  const interest: "very" | "any" | undefined = params.interest === "very" ? "very" : params.interest === "any" ? "any" : undefined
  const from = typeof params.from === "string" ? params.from : undefined
  const to = typeof params.to === "string" ? params.to : undefined
  const requestedSize = Number(params.size)
  const PAGE_SIZE = PAGE_SIZES.includes(requestedSize) ? requestedSize : 25
  const page = Math.max(1, Number(params.page) || 1)

  const productFilter = typeof params.product === "string" ? params.product : undefined
  const customKey = typeof params.cf === "string" ? params.cf : undefined
  const customValue = typeof params.cfv === "string" ? params.cfv.trim() : ""

  const [fields, pickerProducts] = await Promise.all([listCustomFields(organization.id, "LEAD"), listProductsForPicker(organization.id)])
  const customField = customKey && customValue ? fields.find((field) => field.key === customKey) : undefined
  const custom = customField ? { key: customField.key, type: customField.type, value: customValue } : null

  const filters = { q, source, pipeline, health, followUp, interest, from, to, custom, product: productFilter }
  const hasFilters = !!(q || source || pipeline || health || followUp || interest || from || to || custom || productFilter)

  const [{ leads, total }, sources, pipelines, assignableMembers, pipelineChoices, waitingCount] = await Promise.all([
    listLeadsPage({ organizationId: organization.id, timeZone: organization.timezone, filters, page, pageSize: PAGE_SIZE }),
    listSourcesForOrg(organization.id),
    listPipelinesForOrg(organization.id),
    canReassign ? getAssignableMembersForOrg(organization.id, ["TELECALLER", "MEMBER"]) : Promise.resolve([]),
    canReassign ? listPipelinesWithStages(organization.id) : Promise.resolve([]),
    prisma.lead.count({ where: { organizationId: organization.id, pipelineId: null } }),
  ])
  const waitingView = pipeline === "none"
  const viewHref = (view: "all" | "waiting") => {
    const next = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) if (typeof value === "string" && key !== "page" && key !== "pipeline") next.set(key, value)
    if (view === "waiting") next.set("pipeline", "none")
    const text = next.toString()
    return text ? `/dashboard/leads?${text}` : "/dashboard/leads"
  }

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
    customValues: lead.customValues as Record<string, unknown>,
    stage: lead.stage,
    needsFollowUp: !!lead.needsFollowUpAt,
    interestLevel: lead.interestLevel,
    interestReason: lead.interestReason,
    pipelineName: lead.pipeline?.name ?? null,
    pipelineStage: lead.pipelineStage,
    assignedTo: lead.assignedTo,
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
      <AutoRefresh intervalMs={20_000} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Leads Pipeline</h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Real-time lead inbox, pipeline stage, and telecaller assignment across all connected channels.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AddCustomerDialog
            fields={fields}
            pipelines={pipelines.map((p) => ({ id: p.id, name: p.name }))}
            assignees={canReassign ? assignableMembers.map((m) => ({ id: m.userId, name: m.user.name, title: m.title })) : null}
            canCreateDetail={canReassign}
            products={pickerProducts}
          />
          {canReassign && (
            <Link
              href="/dashboard/leads/import"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C7D1EE] bg-white px-3 py-2 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#E9EFFF] transition-colors"
            >
              Import
            </Link>
          )}
          {canReassign && (
            <Link
              href="/dashboard/calls/reports"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C7D1EE] bg-white px-3 py-2 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#E9EFFF] transition-colors"
            >
              Call reports
            </Link>
          )}
        </div>
      </div>

      {canReassign && (
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Lead view">
          <Link href={viewHref("all")} role="tab" aria-selected={!waitingView} className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${!waitingView ? "bg-brand text-white" : "bg-white text-neutral-600 ring-1 ring-[#DCE3F5] hover:bg-brand-50"}`}>All leads</Link>
          <Link href={viewHref("waiting")} role="tab" aria-selected={waitingView} className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${waitingView ? "bg-brand text-white" : "bg-white text-neutral-600 ring-1 ring-[#DCE3F5] hover:bg-brand-50"}`}>
            Waiting for a pipeline
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${waitingView ? "bg-white text-brand" : waitingCount ? "bg-brand-100 text-brand-700" : "bg-neutral-100 text-neutral-500"}`}>{waitingCount}</span>
          </Link>
        </div>
      )}
      {canReassign && waitingView && (
        <p className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-4 py-3 text-xs leading-5 text-neutral-600">
          These leads have not been added to a pipeline yet. To add a group, choose a form under <strong>All sources</strong>, tick the leads (or tick the box at the top for everything shown), and press <strong>Add to pipeline</strong>.
        </p>
      )}

      <LeadsFilterBar
        sources={sources.map((s) => ({ id: s.id, name: s.name }))}
        pipelines={pipelines.map((p) => ({ id: p.id, name: p.name }))}
        fields={fields.map((f) => ({ key: f.key, label: f.label, type: f.type, options: f.options }))}
        products={pickerProducts.map((product) => ({ id: product.id, name: product.name }))}
      />

      {rows.length === 0 ? (
        waitingView && !q && !source && !health && !followUp && !from && !to ? (
          <EmptyState
            icon={Inbox}
            title="Nothing is waiting"
            description="Every lead has been added to a pipeline. New leads that are not sent to a pipeline automatically will appear here."
            action={
              <Button asChild variant="outline" className="rounded-xl border-[#C7D1EE] hover:bg-[#F5F8FF]">
                <Link href="/dashboard/leads">See all leads</Link>
              </Button>
            }
          />
        ) : hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="No leads match these filters"
            description="Try widening the date range or clearing the search."
            action={
              <Button asChild variant="outline" className="rounded-xl border-[#C7D1EE] hover:bg-[#F5F8FF]">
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
              <Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700">
                <Link href="/dashboard/sources">Go to sources</Link>
              </Button>
            }
          />
        )
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
            <LeadsTable
              leads={rows}
              canReassign={canReassign}
              assignees={assignableMembers.map((m) => ({ id: m.userId, name: m.user.name, title: m.title }))}
              pipelines={pipelineChoices}
              fields={fields.slice(0, 2)}
              waitingTotal={waitingView ? total : null}
              waitingFilters={{ q, source, health, followUp: followUp || undefined, from, to, product: productFilter, custom: custom ?? undefined }}
            />
          </div>
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <div className="flex flex-wrap items-center gap-4">
              <p className="text-muted-foreground text-sm">
                Showing {start}-{end} of {total}
              </p>
              <PageSizeSelect size={PAGE_SIZE} />
            </div>
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href={buildPageHref(params, Math.max(1, page - 1))}
                    aria-disabled={page <= 1}
                    tabIndex={page <= 1 ? -1 : undefined}
                    className={page <= 1 ? "pointer-events-none opacity-40" : undefined}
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
                    tabIndex={page >= totalPages ? -1 : undefined}
                    className={page >= totalPages ? "pointer-events-none opacity-40" : undefined}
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
