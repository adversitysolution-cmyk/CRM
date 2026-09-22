import "server-only"
import { prisma } from "@/lib/db"

const DAY_MS = 24 * 60 * 60 * 1000

export async function getPlatformStats() {
  const now = new Date()
  const todayStart = new Date(now.getTime() - DAY_MS)
  const last7Start = new Date(now.getTime() - 7 * DAY_MS)
  const last30Start = new Date(now.getTime() - 30 * DAY_MS)

  const [
    totalClients,
    totalUsers,
    totalLeads,
    totalSources,
    totalApiKeys,
    apiCallsToday,
    apiCallsLast7,
    apiCallsLast30,
    apiCallsAllTime,
    avgLatency,
    loginsToday,
    failedLoginsToday,
    signupsToday,
    recentDeletions,
  ] = await Promise.all([
    prisma.organization.count(),
    prisma.user.count(),
    prisma.lead.count(),
    prisma.leadSource.count(),
    prisma.apiKey.count({ where: { revokedAt: null } }),
    prisma.apiRequestLog.count({ where: { createdAt: { gte: todayStart } } }),
    prisma.apiRequestLog.count({ where: { createdAt: { gte: last7Start } } }),
    prisma.apiRequestLog.count({ where: { createdAt: { gte: last30Start } } }),
    prisma.apiRequestLog.count(),
    prisma.apiRequestLog.aggregate({
      _avg: { latencyMs: true },
      where: { createdAt: { gte: last7Start } },
    }),
    prisma.loginEvent.count({ where: { createdAt: { gte: todayStart }, success: true } }),
    prisma.loginEvent.count({ where: { createdAt: { gte: todayStart }, success: false } }),
    prisma.user.count({ where: { createdAt: { gte: todayStart } } }),
    prisma.adminAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
  ])

  return {
    totalClients,
    totalUsers,
    totalLeads,
    totalSources,
    totalApiKeys,
    apiCalls: { today: apiCallsToday, last7: apiCallsLast7, last30: apiCallsLast30, allTime: apiCallsAllTime },
    avgLatencyMs: Math.round(avgLatency._avg.latencyMs ?? 0),
    loginsToday,
    failedLoginsToday,
    signupsToday,
    recentDeletions,
  }
}

export async function getApiCallsPerDay(days = 14) {
  const now = new Date()
  const start = new Date(now.getTime() - (days - 1) * DAY_MS)
  start.setUTCHours(0, 0, 0, 0)

  const logs = await prisma.apiRequestLog.findMany({
    where: { createdAt: { gte: start } },
    select: { createdAt: true },
  })

  const counts = new Map<string, number>()
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * DAY_MS)
    counts.set(d.toISOString().slice(0, 10), 0)
  }
  for (const log of logs) {
    const key = log.createdAt.toISOString().slice(0, 10)
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  return [...counts.entries()].map(([date, count]) => ({ date, count }))
}

export type AdminOrgListItem = Awaited<ReturnType<typeof listOrganizationsForAdmin>>[number]

export async function listOrganizationsForAdmin(search?: string) {
  const orgs = await prisma.organization.findMany({
    where: search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { memberships: { some: { user: { email: { contains: search, mode: "insensitive" } } } } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      memberships: {
        where: { role: "OWNER" },
        take: 1,
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      _count: { select: { leads: true, sources: true, apiKeys: true, requests: true } },
    },
  })

  return orgs.map((org) => ({
    id: org.id,
    name: org.name,
    companyType: org.companyType,
    createdAt: org.createdAt,
    owner: org.memberships[0]?.user ?? null,
    leadCount: org._count.leads,
    sourceCount: org._count.sources,
    apiKeyCount: org._count.apiKeys,
    apiCallCount: org._count.requests,
  }))
}

export async function getOrganizationForAdmin(orgId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: {
      memberships: { include: { user: true }, orderBy: { createdAt: "asc" } },
      sources: { orderBy: { createdAt: "desc" } },
      apiKeys: { orderBy: { createdAt: "desc" } },
      _count: { select: { leads: true, sources: true, apiKeys: true, requests: true } },
    },
  })
  if (!org) return null

  const userIds = org.memberships.map((m) => m.userId)
  const [apiCallsLast30, recentLogins, requestsPerDay] = await Promise.all([
    prisma.apiRequestLog.count({
      where: { organizationId: orgId, createdAt: { gte: new Date(Date.now() - 30 * DAY_MS) } },
    }),
    prisma.loginEvent.findMany({
      where: { userId: { in: userIds } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    getOrgApiCallsPerDay(orgId, 14),
  ])

  return {
    id: org.id,
    name: org.name,
    companyType: org.companyType,
    timezone: org.timezone,
    createdAt: org.createdAt,
    members: org.memberships.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      joinedAt: m.createdAt,
    })),
    sources: org.sources.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      active: s.active,
      createdAt: s.createdAt,
      lastLeadAt: s.lastLeadAt,
    })),
    apiKeys: org.apiKeys.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt,
      revokedAt: k.revokedAt,
    })),
    leadCount: org._count.leads,
    sourceCount: org._count.sources,
    apiKeyCount: org._count.apiKeys,
    apiCallCountAllTime: org._count.requests,
    apiCallsLast30,
    recentLogins,
    requestsPerDay,
  }
}

async function getOrgApiCallsPerDay(organizationId: string, days: number) {
  const now = new Date()
  const start = new Date(now.getTime() - (days - 1) * DAY_MS)
  start.setUTCHours(0, 0, 0, 0)

  const logs = await prisma.apiRequestLog.findMany({
    where: { organizationId, createdAt: { gte: start } },
    select: { createdAt: true },
  })

  const counts = new Map<string, number>()
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * DAY_MS)
    counts.set(d.toISOString().slice(0, 10), 0)
  }
  for (const log of logs) {
    const key = log.createdAt.toISOString().slice(0, 10)
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  return [...counts.entries()].map(([date, count]) => ({ date, count }))
}
