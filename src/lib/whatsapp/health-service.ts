import "server-only"
import { prisma } from "@/lib/db"
import { assessHealth, eventKind, MARKETING_PER_PERSON_PER_WEEK, type Health } from "@/lib/whatsapp/number-health"

const WEEK = 7 * 86_400_000

export type NumberHealth = Health & { quality: string | null; tier: string | null; optOuts30d: number; optOuts7d: number; marketingSent7d: number; sent7d: number; failed7d: number; lastEvent: string | null; lastEventAt: Date | null }

/** How a company's WhatsApp number is doing, from Meta's rating and from what we have sent and what came back. */
export async function loadNumberHealth(organizationId: string, accountId?: string): Promise<NumberHealth | null> {
  const account = await prisma.whatsAppAccount.findFirst({ where: { organizationId, ...(accountId ? { id: accountId } : {}) }, orderBy: { connectedAt: "asc" }, select: { id: true, qualityRating: true, messagingTier: true, healthEvent: true, healthEventAt: true } })
  if (!account) return null
  const since7 = new Date(Date.now() - WEEK)
  const since30 = new Date(Date.now() - 30 * 86_400_000)
  const [marketing, sent, failed, optOuts7d, optOuts30d] = await Promise.all([
    prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "WhatsAppMessage" m
      JOIN "WhatsAppTemplate" t ON t."accountId" = m."accountId" AND t."name" = m."templateName" AND t."language" = m."templateLanguage"
      WHERE m."accountId" = ${account.id} AND m."direction" = 'OUTBOUND' AND m."kind" = 'TEMPLATE' AND t."category" = 'MARKETING' AND m."createdAt" >= ${since7}`,
    prisma.whatsAppMessage.count({ where: { accountId: account.id, direction: "OUTBOUND", createdAt: { gte: since7 } } }),
    prisma.whatsAppMessage.count({ where: { accountId: account.id, direction: "OUTBOUND", status: "FAILED", createdAt: { gte: since7 }, NOT: { errorCode: { in: [131026] } } } }),
    prisma.whatsAppContact.count({ where: { organizationId, optOutSource: "reply", optOutAt: { gte: since7 } } }),
    prisma.whatsAppContact.count({ where: { organizationId, optOutSource: "reply", optOutAt: { gte: since30 } } }),
  ])
  const recent = account.healthEventAt && account.healthEventAt >= since7 ? eventKind(account.healthEvent) : null
  const marketingSent7d = marketing[0]?.n ?? 0
  const health = assessHealth({ quality: account.qualityRating, marketingSent7d, optOuts7d, sent7d: sent, failed7d: failed, recentEvent: recent })
  return { ...health, quality: account.qualityRating, tier: account.messagingTier, optOuts7d, optOuts30d, marketingSent7d, sent7d: sent, failed7d: failed, lastEvent: account.healthEvent, lastEventAt: account.healthEventAt }
}

const cache = new Map<string, { at: number; paused: boolean }>()
const keyOf = (organizationId: string, accountId?: string) => `${organizationId}:${accountId ?? ""}`

/** True while the number is in "protect" mode, so marketing messages should wait. Cached for a few minutes: this is asked once per message. */
export async function marketingPaused(organizationId: string, accountId?: string): Promise<boolean> {
  const key = keyOf(organizationId, accountId)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.paused
  const paused = (await loadNumberHealth(organizationId, accountId))?.level === "protect"
  cache.set(key, { at: Date.now(), paused })
  return paused
}

export function forgetHealth(organizationId: string) {
  for (const key of cache.keys()) if (key.startsWith(`${organizationId}:`)) cache.delete(key)
}

/** Marketing messages one person has been sent in the last week, across everything. */
export async function recentMarketingFor(organizationId: string, phone: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM "WhatsAppMessage" m
    JOIN "WhatsAppTemplate" t ON t."accountId" = m."accountId" AND t."name" = m."templateName" AND t."language" = m."templateLanguage"
    WHERE m."organizationId" = ${organizationId} AND m."contactPhone" = ${phone} AND m."direction" = 'OUTBOUND' AND m."kind" = 'TEMPLATE' AND t."category" = 'MARKETING' AND m."status" <> 'FAILED' AND m."createdAt" >= ${new Date(Date.now() - WEEK)}`
  return rows[0]?.n ?? 0
}

export const marketingCapReached = (count: number) => count >= MARKETING_PER_PERSON_PER_WEEK
