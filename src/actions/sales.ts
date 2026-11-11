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

  const variant = await prisma.productVariant.findFirst({
    where: { id: variantId, archivedAt: null, product: { organizationId: organization.id, deletedAt: null } },
    select: { id: true, label: true, costPrice: true, product: { select: { id: true, name: true, warrantyMonths: true } } },
  })
  if (!variant) return { ok: false, message: "That version was not found" }
  const lead = leadId ? await prisma.lead.findFirst({ where: { id: leadId, organizationId: organization.id }, select: { id: true, name: true, email: true, phone: true } }) : null
  if (leadId && !lead) return { ok: false, message: "That customer was not found" }

  const who = lead ? (lead.name ?? lead.email ?? lead.phone ?? "a customer") : buyerLabel
  const log = [who ? `Sold to ${who}` : "Sold", note].filter(Boolean).join(". ")
  const result = await adjustStock({
    organizationId: organization.id,
    variantId,
    reason: "SOLD",
    quantity,
    note: log,
    userId: user.id,
    inTransaction: async (tx, movement) => {
      await tx.productSale.create({
        data: {
          organizationId: organization.id,
          productId: variant.product.id,
          variantId,
          leadId: lead?.id ?? null,
          buyerLabel: lead ? null : buyerLabel || null,
          productName: variant.product.name,
          variantLabel: variant.label,
          quantity,
          unitPrice: price.price,
          unitCost: variant.costPrice,
          warrantyUntil: warrantyEnd(new Date(), variant.product.warrantyMonths),
          note: note || null,
          stockMovementId: movement.id,
          createdById: user.id,
        },
      })
      if (lead) await tx.leadInterest.deleteMany({ where: { organizationId: organization.id, leadId: lead.id, productId: variant.product.id } })
    },
  })
  if (!result.ok) return { ok: false, message: result.message }
  revalidatePath("/dashboard/products")
  revalidatePath(`/dashboard/products/${variant.product.id}`)
  if (lead) {
    await onPurchase({ organizationId: organization.id, leadId: lead.id, actorId: user.id })
    revalidatePath(`/dashboard/calls/${lead.id}`)
  }
  return { ok: true, data: { after: result.after, status: result.status, total: price.price === null ? null : price.price * quantity } }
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
