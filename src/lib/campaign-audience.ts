import "server-only";
import { Prisma, type LeadStage } from "@prisma/client";
import { prisma } from "@/lib/db";
import { resolveDateRange } from "@/lib/timezone";

import {
  audienceSchema,
  type AudienceSelection,
} from "@/lib/campaign-audience-schema";

type AudienceRow = {
  id: string;
  name: string | null;
  email: string;
  sourceId: string | null;
  sourceName: string;
  stage: LeadStage;
  receivedAt: Date;
};

export async function queryCampaignAudience(
  organizationId: string,
  timeZone: string,
  input: AudienceSelection,
  db: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma,
  limit = 25,
  /** Campaigns (bulk marketing sends) may include leads whose consent is still pending; journeys keep the strict rule. */
  allowPendingConsent = false,
) {
  const parsed = audienceSchema.parse(input);
  const terms: Prisma.Sql[] = [
    Prisma.sql`l."organizationId" = ${organizationId}`,
  ];
  if (parsed.mode === "FILTERED") {
    if (parsed.sourceIds.length)
      terms.push(
        Prisma.sql`l."sourceId" IN (${Prisma.join(parsed.sourceIds)})`,
      );
    if (parsed.stages.length)
      terms.push(
        Prisma.sql`l."stage"::text IN (${Prisma.join(parsed.stages)})`,
      );
    if (parsed.interest === "very")
      terms.push(Prisma.sql`l."interestLevel" = 'VERY_INTERESTED'::"InterestLevel"`);
    else if (parsed.interest === "any")
      terms.push(Prisma.sql`l."interestLevel" IS NOT NULL`);
    const range = resolveDateRange(parsed.from, parsed.to, timeZone);
    if (range.gte) terms.push(Prisma.sql`l."receivedAt" >= ${range.gte}`);
    if (range.lt) terms.push(Prisma.sql`l."receivedAt" < ${range.lt}`);
  }
  if (parsed.mode === "MANUAL") {
    if (!parsed.leadIds.length)
      return {
        matching: 0,
        uniqueValid: 0,
        noEmail: 0,
        suppressed: 0,
        available: 0,
        eligible: 0,
        recipients: [] as AudienceRow[],
      };
    terms.push(Prisma.sql`l."id" IN (${Prisma.join(parsed.leadIds)})`);
  }
  // Optional "send to only N people" cap; without one it is effectively unlimited.
  const cap = parsed.limit ?? 2_000_000_000;
  const consentBlocked = allowPendingConsent
    ? Prisma.sql`'UNSUBSCRIBED'::"EmailConsentStatus"`
    : Prisma.sql`'PENDING'::"EmailConsentStatus", 'UNSUBSCRIBED'::"EmailConsentStatus"`;
  const base = Prisma.sql`
    WITH base AS (
      SELECT l."id", l."name", l."email", l."sourceId", l."sourceName", l."stage", l."receivedAt",
             lower(trim(l."email")) AS normalized
      FROM "Lead" l WHERE ${Prisma.join(terms, " AND ")}
    ), valid AS (
      SELECT * FROM base WHERE normalized ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    ), unique_emails AS (
      SELECT DISTINCT ON (normalized) * FROM valid ORDER BY normalized, "receivedAt" DESC, "id" DESC
    ), eligible AS (
      SELECT u.* FROM unique_emails u
      WHERE NOT EXISTS (SELECT 1 FROM "CampaignSuppression" s
        WHERE s."organizationId" = ${organizationId} AND s."emailNormalized" = u.normalized)
        AND NOT EXISTS (SELECT 1 FROM "EmailConsent" c
          WHERE c."organizationId" = ${organizationId} AND c."emailNormalized" = u.normalized
            AND c."status" IN (${consentBlocked}))
    )`;
  const [counts, recipients] = await Promise.all([
    db.$queryRaw<
      [
        {
          matching: number;
          uniqueValid: number;
          noEmail: number;
          suppressed: number;
          available: number;
          eligible: number;
        },
      ]
    >(Prisma.sql`${base}
      SELECT (SELECT count(*)::int FROM base) AS matching,
             (SELECT count(*)::int FROM unique_emails) AS "uniqueValid",
             ((SELECT count(*) FROM base) - (SELECT count(*) FROM valid))::int AS "noEmail",
             ((SELECT count(*) FROM unique_emails) - (SELECT count(*) FROM eligible))::int AS suppressed,
             (SELECT count(*)::int FROM eligible) AS available,
             LEAST((SELECT count(*)::int FROM eligible), ${cap})::int AS eligible`),
    db.$queryRaw<AudienceRow[]>(Prisma.sql`${base}
      SELECT "id", "name", "email", "sourceId", "sourceName", "stage", "receivedAt" FROM eligible
      ORDER BY "receivedAt" DESC, "id" DESC LIMIT ${Math.min(limit, cap)}`),
  ]);
  return { ...counts[0], recipients };
}
