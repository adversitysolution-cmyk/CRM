import "server-only"
import { prisma } from "@/lib/db"

export async function listCampaignsForOrg(organizationId: string) {
  const campaigns = await prisma.campaign.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { leads: true } } },
  })

  if (campaigns.length === 0) return []

  const converted = await prisma.lead.groupBy({
    by: ["campaignId"],
    where: { organizationId, campaignId: { in: campaigns.map((c) => c.id) }, convertedAt: { not: null } },
    _count: { _all: true },
  })
  const convertedMap = new Map(converted.map((c) => [c.campaignId, c._count._all]))

  return campaigns.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    status: c.status,
    startDate: c.startDate,
    endDate: c.endDate,
    createdAt: c.createdAt,
    leadCount: c._count.leads,
    convertedCount: convertedMap.get(c.id) ?? 0,
  }))
}

export async function getCampaignForOrg(organizationId: string, campaignId: string) {
  return prisma.campaign.findFirst({ where: { id: campaignId, organizationId } })
}

/**
 * Full campaign dashboard: totals, stage funnel, per-telecaller breakdown,
 * and the lead list. Four queries run concurrently regardless of campaign
 * size — no per-lead round trips.
 */
export async function getCampaignDashboard(organizationId: string, campaignId: string) {
  const [campaign, stageRows, telecallerRows, leads] = await Promise.all([
    prisma.campaign.findFirst({ where: { id: campaignId, organizationId } }),
    prisma.lead.groupBy({
      by: ["stage"],
      where: { organizationId, campaignId },
      _count: { _all: true },
    }),
    prisma.lead.groupBy({
      by: ["assignedToId"],
      where: { organizationId, campaignId, assignedToId: { not: null } },
      _count: { _all: true },
    }),
    prisma.lead.findMany({
      relationLoadStrategy: "join",
      where: { organizationId, campaignId },
      include: { assignedTo: { select: { id: true, name: true } }, source: true },
      orderBy: { receivedAt: "desc" },
      take: 500,
    }),
  ])

  if (!campaign) return null

  const telecallerIds = telecallerRows.map((r) => r.assignedToId).filter((id): id is string => id !== null)
  const telecallerUsers =
    telecallerIds.length > 0
      ? await prisma.user.findMany({ where: { id: { in: telecallerIds } }, select: { id: true, name: true } })
      : []
  const nameById = new Map(telecallerUsers.map((u) => [u.id, u.name]))

  const stages = ["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP", "CONVERTED", "NOT_INTERESTED", "LOST"] as const
  const stageByName = new Map(stageRows.map((r) => [r.stage, r._count._all]))

  const converted = stageByName.get("CONVERTED") ?? 0
  const total = leads.length
  const called = leads.filter((l) => l.lastContactedAt !== null).length

  return {
    campaign,
    total,
    called,
    pending: total - called,
    converted,
    conversionRate: total > 0 ? Math.round((converted / total) * 1000) / 10 : 0,
    stageFunnel: stages.map((stage) => ({ stage, count: stageByName.get(stage) ?? 0 })),
    telecallerBreakdown: telecallerRows.map((r) => ({
      userId: r.assignedToId as string,
      name: nameById.get(r.assignedToId as string) ?? "Unknown",
      count: r._count._all,
    })),
    leads,
  }
}

export async function countLeadsMatchingCampaignFilters(
  organizationId: string,
  filters: { stage?: string | null; sourceId?: string | null; from?: string | null; to?: string | null }
) {
  const where = buildFilterWhere(organizationId, filters)
  return prisma.lead.count({ where })
}

export async function assignLeadsToCampaign(
  organizationId: string,
  campaignId: string,
  filters: { stage?: string | null; sourceId?: string | null; from?: string | null; to?: string | null }
) {
  const where = buildFilterWhere(organizationId, filters)
  const result = await prisma.lead.updateMany({ where, data: { campaignId } })
  return result.count
}

function buildFilterWhere(
  organizationId: string,
  filters: { stage?: string | null; sourceId?: string | null; from?: string | null; to?: string | null }
) {
  const where: Record<string, unknown> = { organizationId }
  if (filters.stage) where.stage = filters.stage
  if (filters.sourceId) where.sourceId = filters.sourceId
  if (filters.from || filters.to) {
    where.receivedAt = {
      ...(filters.from ? { gte: new Date(filters.from) } : {}),
      ...(filters.to ? { lte: new Date(filters.to) } : {}),
    }
  }
  return where
}
