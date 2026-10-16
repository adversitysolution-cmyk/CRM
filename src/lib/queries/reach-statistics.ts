import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { resolveDateRange } from "@/lib/timezone";

export type ReachStatisticsFilters = {
  from?: string;
  to?: string;
  campaignId?: string;
  formId?: string;
};

export type CampaignStatisticsRow = {
  id: string;
  name: string;
  status: string;
  startedAt: Date;
  recipients: number;
  sent: number;
  delivered: number;
  bounced: number;
  failed: number;
  opens: number;
  clicks: number;
  totalClicks: number;
  unsubscribed: number;
};

export type FormStatisticsRow = {
  id: string;
  name: string;
  kind: string;
  status: string;
  sourceName: string;
  submissions: number;
  confirmed: number;
  pending: number;
  linkedLeads: number;
};

export function rate(numerator: number, denominator: number) {
  return denominator ? Math.round((numerator / denominator) * 1000) / 10 : 0;
}

export async function getReachStatistics(
  organizationId: string,
  timeZone: string,
  filters: ReachStatisticsFilters,
) {
  const dates = resolveDateRange(filters.from, filters.to, timeZone);
  const from = dates.gte
    ? Prisma.sql`AND c."startedAt" >= ${dates.gte}`
    : Prisma.empty;
  const to = dates.lt
    ? Prisma.sql`AND c."startedAt" < ${dates.lt}`
    : Prisma.empty;
  const selectedCampaign = filters.campaignId
    ? Prisma.sql`AND c."id" = ${filters.campaignId}`
    : Prisma.empty;
  const submissionFrom = dates.gte
    ? Prisma.sql`AND s."submittedAt" >= ${dates.gte}`
    : Prisma.empty;
  const submissionTo = dates.lt
    ? Prisma.sql`AND s."submittedAt" < ${dates.lt}`
    : Prisma.empty;
  const selectedForm = filters.formId
    ? Prisma.sql`AND f."id" = ${filters.formId}`
    : Prisma.empty;

  const [campaigns, forms, campaignOptions, formOptions] = await Promise.all([
    prisma.$queryRaw<CampaignStatisticsRow[]>(Prisma.sql`
      WITH selected AS (
        SELECT c."id", c."name", c."status", c."startedAt"
        FROM "Campaign" c
        WHERE c."organizationId" = ${organizationId}
          AND c."channel" = 'EMAIL' AND c."startedAt" IS NOT NULL
          ${from} ${to} ${selectedCampaign}
      ), event_flags AS (
        SELECT e."recipientId",
          bool_or(e."type" = 'OPENED') AS opened,
          bool_or(e."type" = 'CLICKED') AS clicked,
          bool_or(e."type" = 'UNSUBSCRIBED') AS unsubscribed,
          bool_or(e."type" = 'BOUNCED') AS bounced,
          count(*) FILTER (WHERE e."type" = 'CLICKED')::int AS total_clicks
        FROM "CampaignEvent" e
        JOIN "CampaignRecipient" r ON r."id" = e."recipientId"
        JOIN selected c ON c."id" = r."campaignId"
        GROUP BY e."recipientId"
      ), totals AS (
        SELECT r."campaignId",
          count(*)::int AS recipients,
          count(*) FILTER (WHERE r."sentAt" IS NOT NULL)::int AS sent,
          count(*) FILTER (WHERE r."deliveredAt" IS NOT NULL OR r."status" = 'DELIVERED')::int AS delivered,
          count(*) FILTER (WHERE r."status" = 'BOUNCED' OR coalesce(e.bounced, false))::int AS bounced,
          count(*) FILTER (WHERE r."status" = 'FAILED')::int AS failed,
          count(*) FILTER (WHERE coalesce(e.opened, false))::int AS opens,
          count(*) FILTER (WHERE coalesce(e.clicked, false))::int AS clicks,
          coalesce(sum(e.total_clicks), 0)::int AS "totalClicks",
          count(*) FILTER (WHERE coalesce(e.unsubscribed, false))::int AS unsubscribed
        FROM "CampaignRecipient" r
        JOIN selected c ON c."id" = r."campaignId"
        LEFT JOIN event_flags e ON e."recipientId" = r."id"
        GROUP BY r."campaignId"
      )
      SELECT c."id", c."name", c."status"::text, c."startedAt",
        coalesce(t.recipients, 0)::int AS recipients,
        coalesce(t.sent, 0)::int AS sent,
        coalesce(t.delivered, 0)::int AS delivered,
        coalesce(t.bounced, 0)::int AS bounced,
        coalesce(t.failed, 0)::int AS failed,
        coalesce(t.opens, 0)::int AS opens,
        coalesce(t.clicks, 0)::int AS clicks,
        coalesce(t."totalClicks", 0)::int AS "totalClicks",
        coalesce(t.unsubscribed, 0)::int AS unsubscribed
      FROM selected c LEFT JOIN totals t ON t."campaignId" = c."id"
      ORDER BY c."startedAt" DESC, c."id" DESC
    `),
    prisma.$queryRaw<FormStatisticsRow[]>(Prisma.sql`
      SELECT f."id", f."name", f."kind"::text, f."status"::text,
        src."name" AS "sourceName",
        count(s."id")::int AS submissions,
        count(s."id") FILTER (WHERE s."status" = 'CONFIRMED')::int AS confirmed,
        count(s."id") FILTER (WHERE s."status" = 'PENDING_CONFIRMATION')::int AS pending,
        count(s."id") FILTER (WHERE s."leadId" IS NOT NULL)::int AS "linkedLeads"
      FROM "LeadForm" f
      JOIN "LeadSource" src ON src."id" = f."sourceId"
      LEFT JOIN "LeadFormSubmission" s ON s."formId" = f."id"
        ${submissionFrom} ${submissionTo}
      WHERE f."organizationId" = ${organizationId} AND f."deletedAt" IS NULL
        ${selectedForm}
      GROUP BY f."id", src."name"
      ORDER BY submissions DESC, f."name" ASC
    `),
    prisma.campaign.findMany({
      where: { organizationId, channel: "EMAIL", startedAt: { not: null } },
      orderBy: { startedAt: "desc" },
      select: { id: true, name: true },
    }),
    prisma.leadForm.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const totals = campaigns.reduce(
    (acc, row) => {
      acc.sent += row.sent;
      acc.recipients += row.recipients;
      acc.delivered += row.delivered;
      acc.bounced += row.bounced;
      acc.failed += row.failed;
      acc.opens += row.opens;
      acc.clicks += row.clicks;
      acc.unsubscribed += row.unsubscribed;
      return acc;
    },
    {
      sent: 0,
      recipients: 0,
      delivered: 0,
      bounced: 0,
      failed: 0,
      opens: 0,
      clicks: 0,
      unsubscribed: 0,
    },
  );
  const formTotals = forms.reduce(
    (acc, row) => {
      acc.submissions += row.submissions;
      if (row.kind === "SIGNUP") acc.confirmedSignups += row.confirmed;
      if (row.kind === "UNSUBSCRIBE")
        acc.confirmedUnsubscribes += row.confirmed;
      acc.pending += row.pending;
      acc.linkedLeads += row.linkedLeads;
      return acc;
    },
    {
      submissions: 0,
      confirmedSignups: 0,
      confirmedUnsubscribes: 0,
      pending: 0,
      linkedLeads: 0,
    },
  );
  return { campaigns, forms, campaignOptions, formOptions, totals, formTotals };
}
