"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { adjustStock } from "@/lib/stock-service"
import { MAX_STOCK } from "@/lib/stock"
import type { StockStatus } from "@/lib/stock"
import type { ActionResult } from "@/actions/auth"

const schema = z.object({
  variantId: z.string().min(1),
  reason: z.enum(["RECEIVED", "SOLD", "RETURNED", "REMOVED", "CORRECTION"]),
  quantity: z.number().int().min(0).max(MAX_STOCK),
  note: z.string().trim().max(200).optional(),
})

/** Receive, sell, return, remove or recount stock for one version. Owners and admins only. */
export async function changeStock(input: unknown): Promise<ActionResult<{ after: number; status: StockStatus }>> {
  const { organization, user, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can change stock" }
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Enter a whole number" }
  const result = await adjustStock({ organizationId: organization.id, userId: user.id, ...parsed.data })
  if (!result.ok) return { ok: false, message: result.message }
  revalidatePath("/dashboard/products")
  return { ok: true, data: { after: result.after, status: result.status } }
}

/** Turns the optional low-stock email on or off for the whole company. */
export async function setLowStockEmail(enabled: boolean): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can change this" }
  await prisma.organization.update({ where: { id: organization.id }, data: { lowStockEmail: enabled === true } })
  revalidatePath("/dashboard/products/low-stock")
  return { ok: true }
}
