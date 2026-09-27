import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { resolveDateRange } from "@/lib/timezone"
import { leadHealthWhere, type LeadHealth } from "@/lib/lead-health"

export type LeadFilters = {
  from?: string | null
  to?: string | null
  source?: string | null
  pipeline?: string | null
  health?: LeadHealth | null
  q?: string | null
}

function buildWhere(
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
  if (filters.source) where.sourceId = filters.source
  if (filters.pipeline) where.pipelineId = filters.pipeline
  if (filters.health) where.AND = [leadHealthWhere(filters.health)]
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
  const where = buildWhere(organizationId, filters, timeZone)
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
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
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
  const where = buildWhere(organizationId, filters, timeZone)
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
  const where = buildWhere(organizationId, filters, timeZone)
  if (cursor) {
    where.OR = undefined
    const baseWhere = buildWhere(organizationId, filters, timeZone)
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
