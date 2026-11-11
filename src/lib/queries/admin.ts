import "server-only";
import { prisma } from "@/lib/db";

const DAY_MS = 24 * 60 * 60 * 1000;

type PlatformStatsRow = {
  total_clients: number;
  total_users: number;
  total_leads: number;
  total_sources: number;
  total_api_keys: number;
  api_calls_today: number;
  api_calls_last7: number;
  api_calls_last30: number;
  api_calls_all_time: number;
  avg_latency_ms: number | null;
  logins_today: number;
  failed_logins_today: number;
  signups_today: number;
  pending_requests: number;
  active_subscriptions: number;
  past_due_subscriptions: number;
  renewals_next10: number;
  verified_revenue: number;
};

/**
 * The DB for this project sits behind an SSH tunnel, so every round trip
 * costs ~150-300ms regardless of how simple the query is. Firing 14 separate
 * counts (even inside Promise.all) was serializing to 2-3s per admin page
 * load. This packs every count into one scalar-subquery statement — one
 * round trip instead of fourteen — plus one more for the audit log rows.
 */
export async function getPlatformStats() {
  const now = new Date();
  const todayStart = new Date(now.getTime() - DAY_MS);
  const last7Start = new Date(now.getTime() - 7 * DAY_MS);
  const last30Start = new Date(now.getTime() - 30 * DAY_MS);

  const [[row], recentDeletions] = await Promise.all([
    prisma.$queryRaw<PlatformStatsRow[]>`
      SELECT
        (SELECT count(*)::int FROM "Organization") AS total_clients,
        (SELECT count(*)::int FROM "User") AS total_users,
        (SELECT count(*)::int FROM "Lead") AS total_leads,
        (SELECT count(*)::int FROM "LeadSource") AS total_sources,
        (SELECT count(*)::int FROM "ApiKey" WHERE "revokedAt" IS NULL) AS total_api_keys,
        (SELECT count(*)::int FROM "ApiRequestLog" WHERE "createdAt" >= ${todayStart}) AS api_calls_today,
        (SELECT count(*)::int FROM "ApiRequestLog" WHERE "createdAt" >= ${last7Start}) AS api_calls_last7,
        (SELECT count(*)::int FROM "ApiRequestLog" WHERE "createdAt" >= ${last30Start}) AS api_calls_last30,
        (SELECT count(*)::int FROM "ApiRequestLog") AS api_calls_all_time,
        (SELECT avg("latencyMs")::float FROM "ApiRequestLog" WHERE "createdAt" >= ${last7Start}) AS avg_latency_ms,
        (SELECT count(*)::int FROM "LoginEvent" WHERE "createdAt" >= ${todayStart} AND success = true) AS logins_today,
        (SELECT count(*)::int FROM "LoginEvent" WHERE "createdAt" >= ${todayStart} AND success = false) AS failed_logins_today,
        (SELECT count(*)::int FROM "User" WHERE "createdAt" >= ${todayStart}) AS signups_today,
        (SELECT count(*)::int FROM "CallbackRequest" WHERE status = 'NEW') AS pending_requests
        ,(SELECT count(*)::int FROM "Organization" WHERE "subscriptionStatus" = 'ACTIVE') AS active_subscriptions
        ,(SELECT count(*)::int FROM "Organization" WHERE "subscriptionStatus" = 'PAST_DUE') AS past_due_subscriptions
        ,(SELECT count(*)::int FROM "Organization" WHERE "subscriptionEndsAt" BETWEEN now() AND now() + interval '10 days') AS renewals_next10
        ,(SELECT COALESCE(sum(amount),0)::float FROM "SubscriptionInvoice" WHERE status = 'PAID') AS verified_revenue
    `,
    prisma.adminAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
  ]);

  return {
    totalClients: row.total_clients,
    totalUsers: row.total_users,
    totalLeads: row.total_leads,
    totalSources: row.total_sources,
    totalApiKeys: row.total_api_keys,
    apiCalls: {
      today: row.api_calls_today,
      last7: row.api_calls_last7,
      last30: row.api_calls_last30,
      allTime: row.api_calls_all_time,
    },
    avgLatencyMs: Math.round(row.avg_latency_ms ?? 0),
    loginsToday: row.logins_today,
    failedLoginsToday: row.failed_logins_today,
    signupsToday: row.signups_today,
    pendingRequests: row.pending_requests,
    activeSubscriptions: row.active_subscriptions,
    pastDueSubscriptions: row.past_due_subscriptions,
    renewalsNext10: row.renewals_next10,
    verifiedRevenue: row.verified_revenue,
    recentDeletions,
  };
}

export async function getApiCallsPerDay(days = 14) {
  const now = new Date();
  const start = new Date(now.getTime() - (days - 1) * DAY_MS);
  start.setUTCHours(0, 0, 0, 0);

  const logs = await prisma.apiRequestLog.findMany({
    where: { createdAt: { gte: start } },
    select: { createdAt: true },
  });

  const counts = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * DAY_MS);
    counts.set(d.toISOString().slice(0, 10), 0);
  }
  for (const log of logs) {
    const key = log.createdAt.toISOString().slice(0, 10);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return [...counts.entries()].map(([date, count]) => ({ date, count }));
}

export type AdminOrgListItem = Awaited<
  ReturnType<typeof listOrganizationsForAdmin>
>[number];

export async function listOrganizationsForAdmin(search?: string) {
  const orgs = await prisma.organization.findMany({
    relationLoadStrategy: "join",
    where: search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            {
              memberships: {
                some: {
                  user: { email: { contains: search, mode: "insensitive" } },
                },
              },
            },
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
      _count: {
        select: { leads: true, sources: true, apiKeys: true, requests: true },
      },
    },
  });

  return orgs.map((org) => ({
    id: org.id,
    name: org.name,
    companyType: org.companyType,
    createdAt: org.createdAt,
    plan: org.plan,
    subscriptionStatus: org.subscriptionStatus,
    owner: org.memberships[0]?.user ?? null,
    leadCount: org._count.leads,
    sourceCount: org._count.sources,
    apiKeyCount: org._count.apiKeys,
    apiCallCount: org._count.requests,
  }));
}

export async function getOrganizationForAdmin(orgId: string) {
  const org = await prisma.organization.findUnique({
    relationLoadStrategy: "join",
    where: { id: orgId },
    include: {
      memberships: { include: { user: true }, orderBy: { createdAt: "asc" } },
      sources: { orderBy: { createdAt: "desc" } },
      apiKeys: { orderBy: { createdAt: "desc" } },
      _count: {
        select: { leads: true, sources: true, apiKeys: true, requests: true },
      },
    },
  });
  if (!org) return null;

  const userIds = org.memberships.map((m) => m.userId);
  const [apiCallsLast30, recentLogins, requestsPerDay] = await Promise.all([
    prisma.apiRequestLog.count({
      where: {
        organizationId: orgId,
        createdAt: { gte: new Date(Date.now() - 30 * DAY_MS) },
      },
    }),
    prisma.loginEvent.findMany({
      where: { userId: { in: userIds } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    getOrgApiCallsPerDay(orgId, 14),
  ]);

  return {
    id: org.id,
    name: org.name,
    companyType: org.companyType,
    timezone: org.timezone,
    createdAt: org.createdAt,
    plan: org.plan,
    subscriptionStatus: org.subscriptionStatus,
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
  };
}

async function getOrgApiCallsPerDay(organizationId: string, days: number) {
  const now = new Date();
  const start = new Date(now.getTime() - (days - 1) * DAY_MS);
  start.setUTCHours(0, 0, 0, 0);

  const logs = await prisma.apiRequestLog.findMany({
    where: { organizationId, createdAt: { gte: start } },
    select: { createdAt: true },
  });

  const counts = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * DAY_MS);
    counts.set(d.toISOString().slice(0, 10), 0);
  }
  for (const log of logs) {
    const key = log.createdAt.toISOString().slice(0, 10);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return [...counts.entries()].map(([date, count]) => ({ date, count }));
}

export async function listCallbackRequests() {
  return prisma.callbackRequest.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: { convertedOrg: { select: { id: true, name: true } } },
  });
}
