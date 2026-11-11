import "server-only"
import { prisma } from "@/lib/db"

export type AttentionItem = { label: string; count: number; href: string; tone: "bad" | "warn" }

/** Things an owner should look at today. Two queries, run together. */
export async function getAttentionItems(organizationId: string): Promise<AttentionItem[]> {
  const now = new Date()
  const [[leadCounts], failedJourney, openAlerts, [stockCounts]] = await Promise.all([
    prisma.$queryRaw<{ followUp: bigint; unassigned: bigint; overdue: bigint; late: bigint }[]>`
      SELECT COUNT(*) FILTER (WHERE l."needsFollowUpAt" IS NOT NULL) AS "followUp",
             COUNT(*) FILTER (WHERE l."assignedToId" IS NULL AND NOT COALESCE(s."isWonStage", false) AND NOT COALESCE(s."isLostStage", false)) AS unassigned,
             COUNT(*) FILTER (WHERE l."nextFollowUpAt" < ${now} AND NOT COALESCE(s."isWonStage", false) AND NOT COALESCE(s."isLostStage", false)) AS overdue,
             COUNT(*) FILTER (WHERE l."awaitingReplySince" IS NOT NULL AND l."replyDueAt" < ${now} AND NOT COALESCE(s."isWonStage", false) AND NOT COALESCE(s."isLostStage", false)) AS late
      FROM "Lead" l LEFT JOIN "PipelineStage" s ON s.id = l."stageId"
      WHERE l."organizationId" = ${organizationId} AND l."dormantAt" IS NULL`,
    prisma.journeyEnrollment.count({ where: { organizationId, status: "FAILED" } }),
    prisma.stockAlert.count({ where: { organizationId, status: "OPEN", product: { status: "ACTIVE" }, variant: { stockOnHand: { gt: 0 } } } }),
    prisma.$queryRaw<{ out: bigint; low: bigint }[]>`
      SELECT COUNT(*) FILTER (WHERE v."stockOnHand" = 0) AS out, COUNT(*) FILTER (WHERE v."stockOnHand" > 0) AS low
      FROM "ProductVariant" v JOIN "Product" p ON p.id = v."productId"
      WHERE p."organizationId" = ${organizationId} AND p."deletedAt" IS NULL AND p.status = 'ACTIVE' AND v."archivedAt" IS NULL AND v."stockOnHand" <= p."lowStockAt"`,
  ])
  const followUp = Number(leadCounts.followUp), unassigned = Number(leadCounts.unassigned), overdue = Number(leadCounts.overdue), late = Number(leadCounts.late)
  const items: AttentionItem[] = []
  if (late) items.push({ label: late === 1 ? "customer is waiting past the reply deadline" : "customers are waiting past the reply deadline", count: late, href: "/dashboard/team-board", tone: "bad" })
  if (failedJourney) items.push({ label: failedJourney === 1 ? "journey email needs a retry" : "journey emails need a retry", count: failedJourney, href: "/dashboard/journeys", tone: "bad" })
  if (followUp) items.push({ label: followUp === 1 ? "lead needs a telecaller" : "leads need a telecaller", count: followUp, href: "/dashboard/leads?followUp=1", tone: "warn" })
  if (overdue) items.push({ label: overdue === 1 ? "follow-up is overdue" : "follow-ups are overdue", count: overdue, href: "/dashboard/leads", tone: "warn" })
  if (unassigned) items.push({ label: unassigned === 1 ? "open lead is unassigned" : "open leads are unassigned", count: unassigned, href: "/dashboard/leads", tone: "warn" })
  if (openAlerts) items.push({ label: openAlerts === 1 ? "stock alert is waiting for you" : "stock alerts are waiting for you", count: openAlerts, href: "/dashboard/products/alerts", tone: "warn" })
  const stockOut = Number(stockCounts?.out ?? 0), stockLow = Number(stockCounts?.low ?? 0)
  if (stockOut) items.push({ label: stockOut === 1 ? "product version is sold out" : "product versions are sold out", count: stockOut, href: "/dashboard/products/low-stock", tone: "bad" })
  if (stockLow) items.push({ label: stockLow === 1 ? "product version is running low" : "product versions are running low", count: stockLow, href: "/dashboard/products/low-stock", tone: "warn" })
  return items
}
