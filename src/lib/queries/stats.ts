import "server-only"
import { prisma } from "@/lib/db"
import { zonedDayStartUtc, addDays, formatDateInZone } from "@/lib/timezone"

export async function getOverviewStats(organizationId: string, timeZone: string) {
  const now = new Date()
  const todayStr = formatDateInZone(now, timeZone)
  const todayStart = zonedDayStartUtc(todayStr, timeZone)
  const sevenDaysStart = zonedDayStartUtc(addDays(todayStr, -6), timeZone)
  const thirtyDaysStart = zonedDayStartUtc(addDays(todayStr, -29), timeZone)

  // One round trip instead of four: the database is often reached over a slow link.
  const [row] = await prisma.$queryRaw<{ total: bigint; today: bigint; last7: bigint; last30: bigint }[]>`
    SELECT COUNT(*) AS total,
           COUNT(*) FILTER (WHERE "receivedAt" >= ${todayStart}) AS today,
           COUNT(*) FILTER (WHERE "receivedAt" >= ${sevenDaysStart}) AS last7,
           COUNT(*) FILTER (WHERE "receivedAt" >= ${thirtyDaysStart}) AS last30
    FROM "Lead" WHERE "organizationId" = ${organizationId}`
  const total = Number(row.total), today = Number(row.today), last7 = Number(row.last7), last30 = Number(row.last30)

  return { total, today, last7, last30 }
}

export async function getLeadsPerDay(organizationId: string, timeZone: string, days = 14) {
  const now = new Date()
  const todayStr = formatDateInZone(now, timeZone)
  const startStr = addDays(todayStr, -(days - 1))
  const start = zonedDayStartUtc(startStr, timeZone)

  const leads = await prisma.lead.findMany({
    where: { organizationId, receivedAt: { gte: start } },
    select: { receivedAt: true },
  })

  const counts = new Map<string, number>()
  for (let i = 0; i < days; i++) {
    counts.set(addDays(startStr, i), 0)
  }
  for (const lead of leads) {
    const d = formatDateInZone(lead.receivedAt, timeZone)
    if (counts.has(d)) counts.set(d, (counts.get(d) ?? 0) + 1)
  }

  return [...counts.entries()].map(([date, count]) => ({ date, count }))
}

export async function getLeadsBySource(organizationId: string) {
  const sources = await prisma.leadSource.findMany({
    where: { organizationId },
    include: { _count: { select: { leads: true } } },
    orderBy: { createdAt: "desc" },
  })
  return sources.map((s) => ({
    id: s.id,
    name: s.name,
    type: s.type,
    count: s._count.leads,
  }))
}

export async function getRecentLeads(organizationId: string, take = 5) {
  return prisma.lead.findMany({
    where: { organizationId },
    orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
    take,
  })
}
