"use server"

import { onPurchase } from "@/lib/after-sales"
import { warrantyEnd } from "@/lib/after-sales-rules"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { maskEmail, maskPhone } from "@/lib/mask"
import { MAX_STOCK, type StockStatus } from "@/lib/stock"
import { parsePrice } from "@/lib/product"
import { adjustStock } from "@/lib/stock-service"
import { markScratchCardUsed, parseScratchCode, redeemScratchCardInTx, ScratchCardError } from "@/lib/scratch-cards"
import { roundMoney } from "@/lib/scratch-card"
import type { ActionResult } from "@/actions/auth"

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can record sales" }

const schema = z.object({
  variantId: z.string().min(1),
  quantity: z.number().int().min(1).max(MAX_STOCK),
  unitPrice: z.union([z.string(), z.number()]).nullable().default(null),
  /// A customer in LeadHub, or null for someone who is not (a walk-in, a bulk order).
  leadId: z.string().nullable().default(null),
  buyerLabel: z.string().trim().max(80).default(""),
  note: z.string().trim().max(200).default(""),
  /// A scratch card or coupon code the customer brings. Only works for a customer in LeadHub, and only for that customer's own phone number.
  scratchCode: z.string().trim().max(40).default(""),
})

/**
 * Records a sale: lowers the stock, saves the money value, and, when the buyer is a customer who had asked about the product,
 * takes them off its waiting list so they are never offered it again. All of it happens together or not at all.
 */
export async function recordSale(input: unknown): Promise<ActionResult<{ after: number; status: StockStatus; total: number | null }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const { organization, user } = context
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Enter a whole number for how many were sold" }
  const { variantId, quantity, leadId, buyerLabel, note } = parsed.data
  const price = parsePrice(parsed.data.unitPrice)
  if (!price.ok) return { ok: false, message: "The price is not valid" }
  const scratchCode = parsed.data.scratchCode ? parseScratchCode(parsed.data.scratchCode) : null
  if (parsed.data.scratchCode && !scratchCode) return { ok: false, message: "That does not look like a card or coupon code. Check it and try again" }
  if (scratchCode && !leadId) return { ok: false, message: "A scratch card can only be used for a customer in LeadHub" }

  const variant = await prisma.productVariant.findFirst({
    where: { id: variantId, archivedAt: null, product: { organizationId: organization.id, deletedAt: null } },
    select: { id: true, label: true, costPrice: true, product: { select: { id: true, name: true, warrantyMonths: true } } },
  })
  if (!variant) return { ok: false, message: "That version was not found" }
  const lead = leadId ? await prisma.lead.findFirst({ where: { id: leadId, organizationId: organization.id }, select: { id: true, name: true, email: true, phone: true } }) : null
  if (leadId && !lead) return { ok: false, message: "That customer was not found" }

  const who = lead ? (lead.name ?? lead.email ?? lead.phone ?? "a customer") : buyerLabel
  const baseTotal = price.price === null ? null : price.price * quantity
  // Set inside the transaction when a card is used, so the sale and the card change together or not at all.
  const usedCard: { current: { discount: number; newTotal: number | null; campaignName: string } | null } = { current: null }
  const log = [who ? `Sold to ${who}` : "Sold", note].filter(Boolean).join(". ")
  let result
  try {
    result = await adjustStock({
      organizationId: organization.id,
      variantId,
      reason: "SOLD",
      quantity,
      note: log,
      userId: user.id,
      inTransaction: async (tx, movement) => {
        let unitPrice = price.price
        let card: Awaited<ReturnType<typeof redeemScratchCardInTx>> | null = null
        if (scratchCode && lead) {
          card = await redeemScratchCardInTx(tx, { organization, code: scratchCode, leadId: lead.id, productId: variant.product.id, saleTotal: baseTotal })
          unitPrice = roundMoney((card.newTotal ?? 0) / quantity)
          usedCard.current = { discount: card.discount, newTotal: card.newTotal, campaignName: card.campaignName }
        }
        const saleNote = [note, card ? `${card.campaignName} card used: ₹${card.discount} off` : ""].filter(Boolean).join(". ")
        const sale = await tx.productSale.create({
          data: {
            organizationId: organization.id,
            productId: variant.product.id,
            variantId,
            leadId: lead?.id ?? null,
            buyerLabel: lead ? null : buyerLabel || null,
            productName: variant.product.name,
            variantLabel: variant.label,
            quantity,
            unitPrice,
            unitCost: variant.costPrice,
            warrantyUntil: warrantyEnd(new Date(), variant.product.warrantyMonths),
            note: saleNote || null,
            stockMovementId: movement.id,
            createdById: user.id,
          },
          select: { id: true },
        })
        if (card) await markScratchCardUsed(tx, { cardId: card.cardId, saleId: sale.id, userId: user.id, discount: card.discount })
        if (lead) await tx.leadInterest.deleteMany({ where: { organizationId: organization.id, leadId: lead.id, productId: variant.product.id } })
      },
    })
  } catch (error) {
    if (error instanceof ScratchCardError) return { ok: false, message: error.message }
    throw error
  }
  if (!result.ok) return { ok: false, message: result.message }
  revalidatePath("/dashboard/products")
  revalidatePath(`/dashboard/products/${variant.product.id}`)
  if (lead) {
    await onPurchase({ organizationId: organization.id, leadId: lead.id, actorId: user.id })
    revalidatePath(`/dashboard/calls/${lead.id}`)
  }
  if (usedCard.current) revalidatePath("/dashboard/scratch-cards")
  const total = usedCard.current ? usedCard.current.newTotal : baseTotal
  return { ok: true, data: { after: result.after, status: result.status, total } }
}

/** Finds a customer by name, email or phone, for choosing who bought something. Contact details are masked. */
export async function searchCustomers(query: unknown): Promise<ActionResult<{ id: string; name: string; contact: string }[]>> {
  const context = await requireManager()
  if (!context) return DENIED
  const text = z.string().trim().min(2).max(60).safeParse(query)
  if (!text.success) return { ok: true, data: [] }
  const leads = await prisma.lead.findMany({
    where: { organizationId: context.organization.id, OR: [{ name: { contains: text.data, mode: "insensitive" } }, { email: { contains: text.data, mode: "insensitive" } }, { phone: { contains: text.data } }] },
    orderBy: { receivedAt: "desc" },
    take: 8,
    select: { id: true, name: true, email: true, phone: true },
  })
  return {
    ok: true,
    data: leads.map((lead) => ({ id: lead.id, name: lead.name ?? lead.email ?? lead.phone ?? "Customer", contact: [lead.phone ? maskPhone(lead.phone) : "", lead.email ? maskEmail(lead.email) : ""].filter(Boolean).join("  ·  ") })),
  }
}
