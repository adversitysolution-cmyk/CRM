import "server-only"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { maybeCreateRestockAlert } from "@/lib/stock-alerts"
import { notifyLowStock } from "@/lib/low-stock-notify"
import { lowStockEvent } from "@/lib/low-stock"
import { planStockChange, stockStatus, type StockReasonName, type StockStatus } from "@/lib/stock"

export type StockChangeResult =
  | { ok: true; before: number; after: number; status: StockStatus; delta: number; becameAvailable: boolean; becameOut: boolean; lowStockAt: number; productId: string; paused: boolean }
  | { ok: false; message: string }

/**
 * The only place stock is changed. Whether it comes from a button, a sheet or a website feed, it goes through here, so every
 * change is logged with who made it, and a restock (nothing, then something) or a sell-out is noticed in one spot.
 * The version's row is locked while the new count is worked out, so two people selling the last one cannot both succeed.
 */
export async function adjustStock({
  organizationId,
  variantId,
  reason,
  quantity,
  note,
  userId,
  inTransaction,
}: {
  organizationId: string
  variantId: string
  reason: StockReasonName
  quantity: number
  note?: string | null
  userId: string
  /** Extra work that must succeed or fail together with the stock change, such as recording the sale. */
  inTransaction?: (tx: Prisma.TransactionClient, movement: { id: string }) => Promise<void>
}): Promise<StockChangeResult> {
  const result = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ productId: string; stockOnHand: number; lowStockAt: number; status: string }[]>`
      SELECT v."productId", v."stockOnHand", p."lowStockAt", p."status"
      FROM "ProductVariant" v
      JOIN "Product" p ON p."id" = v."productId"
      WHERE v."id" = ${variantId} AND p."organizationId" = ${organizationId} AND p."deletedAt" IS NULL AND v."archivedAt" IS NULL
      FOR UPDATE OF v`
    const row = rows[0]
    if (!row) return { ok: false as const, message: "That version was not found" }
    const plan = planStockChange(reason, quantity, row.stockOnHand)
    if (!plan.ok) return plan
    if (plan.delta === 0) return { ok: false as const, message: "The count is already that number" }
    await tx.productVariant.update({ where: { id: variantId }, data: { stockOnHand: plan.after } })
    const movement = await tx.stockMovement.create({
      data: { organizationId, productId: row.productId, variantId, delta: plan.delta, quantityAfter: plan.after, reason, note: note?.trim() || null, createdById: userId },
      select: { id: true },
    })
    if (inTransaction) await inTransaction(tx, movement)
    return {
      ok: true as const,
      before: row.stockOnHand,
      after: plan.after,
      delta: plan.delta,
      status: stockStatus(plan.after, row.lowStockAt),
      becameAvailable: row.stockOnHand === 0 && plan.after > 0,
      becameOut: row.stockOnHand > 0 && plan.after === 0,
      lowStockAt: row.lowStockAt,
      productId: row.productId,
      paused: row.status === "PAUSED",
    }
  })
  // A sold-out version coming back opens a draft alert for the people waiting. The first stock a product is given
  // (opening stock) never does, and a problem here must never undo or hide the stock change itself.
  // Stock that is received (a delivery, not a correction or a return) also emails the people waiting for that version.
  const received = result.ok && reason === "RECEIVED" && result.delta > 0
  if (result.ok && ((result.becameAvailable && reason !== "OPENING") || received)) {
    try {
      const organization = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } })
      await maybeCreateRestockAlert({ organizationId, variantId, userId, timeZone: organization?.timezone ?? "UTC", automatic: received })
    } catch (error) {
      console.error(JSON.stringify({ event: "restock_alert_failed", variantId, error: error instanceof Error ? error.message : "unknown" }))
    }
  }
  // Stock falling to the warning level, or running out, tells the owners and admins. A paused product stays quiet.
  if (result.ok && !result.paused) {
    const event = lowStockEvent(result.before, result.after, result.lowStockAt)
    if (event) {
      try {
        await notifyLowStock({ organizationId, productId: result.productId, variantId, event, after: result.after, lowAt: result.lowStockAt })
      } catch (error) {
        console.error(JSON.stringify({ event: "low_stock_notify_failed", variantId, error: error instanceof Error ? error.message : "unknown" }))
      }
    }
  }
  return result
}
