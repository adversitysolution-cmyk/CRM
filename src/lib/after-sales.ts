import "server-only"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { logLeadEvent } from "@/lib/lead-events"
import { wakeLead } from "@/lib/dormant"
import { newLinkToken } from "@/lib/link-rules"
import { routeLeadsToPlans } from "@/lib/journeys/plan-routing"
import { purchaseTokensFor } from "@/lib/after-sales-rules"
import type { PurchaseTokens } from "@/lib/journeys/whatsapp-rules"

export function receiptUrl(token: string): string {
  return `${env.APP_URL.replace(/\/$/, "")}/r/${token}`
}

/** The receipt and warranty card link for one sale. One link per sale, reused if asked for again. */
export async function ensureReceiptLink(input: { organizationId: string; leadId: string; saleId: string }) {
  const existing = await prisma.trackedLink.findFirst({ where: { organizationId: input.organizationId, saleId: input.saleId, kind: "RECEIPT" } })
  if (existing) return existing
  return prisma.trackedLink.create({ data: { token: newLinkToken(), organizationId: input.organizationId, leadId: input.leadId, kind: "RECEIPT", saleId: input.saleId } })
}

/** The latest purchase of a customer, as the values for the after-sales tokens. Null when they have bought nothing recorded. */
export async function loadPurchaseTokens(input: { organizationId: string; leadId: string; timeZone: string; reviewUrl: string | null }): Promise<PurchaseTokens | null> {
  const sale = await prisma.productSale.findFirst({ where: { organizationId: input.organizationId, leadId: input.leadId }, orderBy: { createdAt: "desc" }, select: { id: true, productName: true, variantLabel: true, unitPrice: true, createdAt: true, warrantyUntil: true } })
  if (!sale) return null
  const link = await ensureReceiptLink({ organizationId: input.organizationId, leadId: input.leadId, saleId: sale.id })
  return purchaseTokensFor(sale, { timeZone: input.timeZone, receiptLink: receiptUrl(link.token), reviewUrl: input.reviewUrl })
}

/**
 * A customer has bought. Stops the sales and nurture plans (they have nothing left to sell), wakes them if they were set aside,
 * clears what was holding them back, and starts the after-sales plan that fits. Never throws: recording a sale must succeed whatever happens here.
 */
export async function onPurchase(input: { organizationId: string; leadId: string; actorId?: string | null; saleId?: string | null }): Promise<void> {
  try {
    const running = await prisma.journeyEnrollment.findMany({
      where: { organizationId: input.organizationId, leadId: input.leadId, status: { in: ["ACTIVE", "WAITING", "ON_HOLD"] }, journey: { isPlan: true, planPurpose: { in: ["FOLLOW_UP", "NURTURE"] } } },
      select: { id: true },
    })
    if (running.length) await prisma.journeyEnrollment.updateMany({ where: { id: { in: running.map((row) => row.id) }, status: { in: ["ACTIVE", "WAITING", "ON_HOLD"] } }, data: { status: "EXITED", exitReason: "purchased", completedAt: new Date(), nextRunAt: null, waitingMessageId: null, claimedAt: null, heldAt: null, heldReason: null, heldFromStatus: null, heldRemainingMinutes: null } })
    await wakeLead({ organizationId: input.organizationId, leadId: input.leadId, reason: "contacted", actorId: input.actorId ?? null })
    await prisma.lead.updateMany({ where: { id: input.leadId, organizationId: input.organizationId, barrier: { not: null } }, data: { barrier: null, barrierAt: null } })
    await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "PURCHASE", summary: "Bought. Sales messages stopped and after-sales care can begin", actorId: input.actorId ?? null })
    await routeLeadsToPlans(input.organizationId, [input.leadId], "AFTER_SALES")
  } catch (error) {
    console.error(JSON.stringify({ event: "after_sales_failed", error: error instanceof Error ? error.message : "unknown" }))
  }
}
