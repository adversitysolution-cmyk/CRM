import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { addDays, formatDateInZone, zonedDayStartUtc } from "@/lib/timezone"

export type WaitingSource = { sourceId: string | null; sourceName: string; count: number; oldest: Date }

/** Leads that have not been added to any pipeline, grouped by where they came from, biggest group first. */
export async function getWaitingBySource(organizationId: string): Promise<{ total: number; sources: WaitingSource[] }> {
  const groups = await prisma.lead.groupBy({
    by: ["sourceId", "sourceName"],
    where: { organizationId, pipelineId: null },
    _count: { _all: true },
    _min: { receivedAt: true },
  })
  const sources = groups
    .map((group) => ({ sourceId: group.sourceId, sourceName: group.sourceName, count: group._count._all, oldest: group._min.receivedAt ?? new Date() }))
    .sort((a, b) => b.count - a.count || a.oldest.getTime() - b.oldest.getTime())
  return { total: sources.reduce((sum, source) => sum + source.count, 0), sources }
}

export type SourceLeadStats = { total: number; today: number; last7: number; last30: number; waiting: number }

/** Per-source totals over time and how many are still waiting, for the form list. */
export async function getSourceLeadStats(organizationId: string, timeZone: string, sourceIds: string[]): Promise<Map<string, SourceLeadStats>> {
  const stats = new Map<string, SourceLeadStats>()
  if (!sourceIds.length) return stats
  const todayKey = formatDateInZone(new Date(), timeZone)
  const todayStart = zonedDayStartUtc(todayKey, timeZone)
  const last7Start = zonedDayStartUtc(addDays(todayKey, -6), timeZone)
  const last30Start = zonedDayStartUtc(addDays(todayKey, -29), timeZone)
  const rows = await prisma.$queryRaw<{ sourceId: string; total: bigint; today: bigint; last7: bigint; last30: bigint; waiting: bigint }[]>`
    SELECT "sourceId",
           COUNT(*) AS total,
           COUNT(*) FILTER (WHERE "receivedAt" >= ${todayStart}) AS today,
           COUNT(*) FILTER (WHERE "receivedAt" >= ${last7Start}) AS last7,
           COUNT(*) FILTER (WHERE "receivedAt" >= ${last30Start}) AS last30,
           COUNT(*) FILTER (WHERE "pipelineId" IS NULL) AS waiting
    FROM "Lead"
    WHERE "organizationId" = ${organizationId} AND "sourceId" IN (${Prisma.join(sourceIds)})
    GROUP BY "sourceId"`
  for (const row of rows) stats.set(row.sourceId, { total: Number(row.total), today: Number(row.today), last7: Number(row.last7), last30: Number(row.last30), waiting: Number(row.waiting) })
  return stats
}
