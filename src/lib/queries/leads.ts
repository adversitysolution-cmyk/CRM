import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { resolveDateRange } from "@/lib/timezone"
import { leadHealthWhere, type LeadHealth } from "@/lib/lead-health"
import type { CustomFieldTypeName } from "@/lib/custom-fields"

export type LeadFilters = {
  from?: string | null
  to?: string | null
  source?: string | null
  pipeline?: string | null
  health?: LeadHealth | null
  /** Only leads a journey flagged as needing a person's follow-up. */
  followUp?: boolean
  /** "very": only Very interested leads. "any": Interested and Very interested (a journey flagged them, for example after several email clicks). */
  interest?: "very" | "any" | null
  q?: string | null
  /** Only customers who asked about this product. */
  product?: string | null
  /** One extra detail to match, e.g. Budget = "Under 50k". */
  custom?: { key: string; type: CustomFieldTypeName; value: string } | null
}

function customFilterWhere(filter: NonNullable<LeadFilters["custom"]>): Prisma.LeadWhereInput | null {
  const path = [filter.key]
  switch (filter.type) {
    case "SELECT":
    case "DATE":
      return { customValues: { path, equals: filter.value } }
    case "MULTI_SELECT":
      return { customValues: { path, array_contains: [filter.value] } }
    case "NUMBER": {
      const number = Number(filter.value.replace(/,/g, ""))
      return Number.isFinite(number) ? { customValues: { path, equals: number } } : null
    }
    case "TEXT":
      return { customValues: { path, string_contains: filter.value } }
  }
}

export function buildLeadWhere(
  organizationId: string,
  filters: LeadFilters,
  timeZone: string
): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = { organizationId }
  const range = resolveDateRange(filters.from, filters.to, timeZone)
  if (range.gte || range.lt) {
    where.receivedAt = {}
    if (range.gte) where.receivedAt.gte = range.gte
    if (range.lt) where.receivedAt.lt = range.lt
  }
  // "manual" is customers added by hand; they have no connected source, only a source type.
  if (filters.source === "manual") where.sourceType = "MANUAL"
  else if (filters.source === "imported") where.sourceType = "IMPORT"
  else if (filters.source) where.sourceId = filters.source
  // "none" is the Waiting view: leads that have not been added to any pipeline yet.
  if (filters.pipeline === "none") where.pipelineId = null
  else if (filters.pipeline) where.pipelineId = filters.pipeline
  const and: Prisma.LeadWhereInput[] = []
  if (filters.health) and.push(leadHealthWhere(filters.health))
  if (filters.product) and.push({ interests: { some: { productId: filters.product } } })
  if (filters.custom) {
    const custom = customFilterWhere(filters.custom)
    // A value that can't match anything (e.g. letters for a number) shows no leads rather than all of them.
    and.push(custom ?? { id: "" })
  }
  if (and.length) where.AND = and
  if (filters.followUp) where.needsFollowUpAt = { not: null }
  if (filters.interest === "very") where.interestLevel = "VERY_INTERESTED"
  else if (filters.interest === "any") where.interestLevel = { not: null }
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { email: { contains: filters.q, mode: "insensitive" } },
      { phone: { contains: filters.q, mode: "insensitive" } },
    ]
  }
  return where
}

export async function listLeadsPage({
  organizationId,
  timeZone,
  filters,
  page,
  pageSize = 25,
}: {
  organizationId: string
  timeZone: string
  filters: LeadFilters
  page: number
  pageSize?: number
}) {
  const where = buildLeadWhere(organizationId, filters, timeZone)
  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      relationLoadStrategy: "join",
      where,
      include: {
        source: true,
        assignedTo: { select: { id: true, name: true } },
        pipeline: { select: { id: true, name: true } },
        pipelineStage: { select: { name: true, color: true, isWonStage: true, isLostStage: true } },
        stageChanges: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      },
      // Leads a journey flagged as keen come first (Very interested, then Interested), then newest first.
      orderBy: [{ interestLevel: { sort: "asc", nulls: "last" } }, { receivedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.lead.count({ where }),
  ])
  return { leads, total }
}

export async function listLeadsForExport({
  organizationId,
  timeZone,
  filters,
  limit = 50_000,
}: {
  organizationId: string
  timeZone: string
  filters: LeadFilters
  limit?: number
}) {
  const where = buildLeadWhere(organizationId, filters, timeZone)
  const total = await prisma.lead.count({ where })
  if (total > limit) {
    return { tooMany: true as const, total }
  }
  const leads = await prisma.lead.findMany({
    where,
    orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
  })
  return { tooMany: false as const, leads }
}

export async function listLeadsCursor({
  organizationId,
  timeZone,
  filters,
  cursor,
  limit,
}: {
  organizationId: string
  timeZone: string
  filters: LeadFilters
  cursor: { receivedAt: Date; id: string } | null
  limit: number
}) {
  const where = buildLeadWhere(organizationId, filters, timeZone)
  if (cursor) {
    where.OR = undefined
    const baseWhere = buildLeadWhere(organizationId, filters, timeZone)
    return prisma.lead.findMany({
      where: {
        AND: [
          baseWhere,
          {
            OR: [
              { receivedAt: { lt: cursor.receivedAt } },
              {
                AND: [
                  { receivedAt: cursor.receivedAt },
                  { id: { lt: cursor.id } },
                ],
              },
            ],
          },
        ],
      },
      include: { source: true },
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
      take: limit,
    })
  }
  return prisma.lead.findMany({
    where,
    include: { source: true },
    orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
    take: limit,
  })
}

export async function getLeadForOrg(organizationId: string, id: string) {
  return prisma.lead.findFirst({ where: { id, organizationId }, include: { source: true } })
}

export async function deleteLeadForOrg(organizationId: string, id: string) {
  return prisma.lead.deleteMany({ where: { id, organizationId } })
}
