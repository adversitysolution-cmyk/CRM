"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { formatINR } from "@/lib/currency"
import { displayCustomValue } from "@/lib/custom-fields"
import { MAX_SEND_PER_ACTION } from "@/lib/stock-alert"
import { buildStockAlertEmail } from "@/lib/stock-alert-email"
import { campaignPublicBase } from "@/lib/campaign-delivery"
import { alertKindKey, loadWaiting, sendStockAlert } from "@/lib/stock-alerts"
import type { ActionResult } from "@/actions/auth"

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can send stock alerts" }
const noteSchema = z.string().trim().max(300, "Keep the note under 300 characters").optional().transform((value) => value || null)

/** Sends the alert to exactly the people chosen. Nothing is ever sent without this call. */
export async function sendAlert(alertId: string, leadIds: unknown, note: unknown): Promise<ActionResult<{ sent: number; failed: number; skipped: number }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const ids = z.array(z.string().min(1)).min(1).max(MAX_SEND_PER_ACTION).safeParse(leadIds)
  if (!ids.success) return { ok: false, message: `Choose between 1 and ${MAX_SEND_PER_ACTION} people` }
  const cleanNote = noteSchema.safeParse(note)
  if (!cleanNote.success) return { ok: false, message: cleanNote.error.issues[0]?.message }
  const result = await sendStockAlert({
    organization: { id: context.organization.id, name: context.organization.name, timezone: context.organization.timezone },
    user: { id: context.user.id, email: context.user.email },
    alertId,
    leadIds: ids.data,
    note: cleanNote.data,
  })
  revalidatePath("/dashboard/products/alerts")
  revalidatePath(`/dashboard/products/alerts/${alertId}`)
  if (!result.ok) return { ok: false, message: result.message }
  return { ok: true, data: { sent: result.sent, failed: result.failed, skipped: result.rejected.length } }
}

export async function dismissAlert(alertId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.stockAlert.updateMany({ where: { id: alertId, organizationId: context.organization.id, status: "OPEN" }, data: { status: "DISMISSED", resolvedAt: new Date(), resolvedById: context.user.id } })
  if (done.count === 0) return { ok: false, message: "This alert is already closed" }
  revalidatePath("/dashboard/products/alerts")
  revalidatePath("/dashboard/products")
  return { ok: true }
}

/** The email as it would look, for the review screen. Uses the real product and the real stock, with a sample greeting. */
export async function previewAlert(alertId: string, note: unknown): Promise<ActionResult<{ subject: string; html: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const cleanNote = noteSchema.safeParse(note)
  if (!cleanNote.success) return { ok: false, message: cleanNote.error.issues[0]?.message }
  const alert = await prisma.stockAlert.findFirst({ where: { id: alertId, organizationId: context.organization.id }, select: { variantId: true, kind: true, oldPrice: true } })
  if (!alert) return { ok: false, message: "Alert not found" }
  const waiting = await loadWaiting(context.organization.id, alert.variantId, context.organization.timezone, alertKindKey(alert.kind))
  if (!waiting) return { ok: false, message: "Product not found" }
  const product = await prisma.product.findUnique({ where: { id: waiting.product.id }, select: { specValues: true, typeId: true, images: { orderBy: { position: "asc" }, take: 1, select: { fileId: true } } } })
  const fields = product?.typeId ? await prisma.customField.findMany({ where: { organizationId: context.organization.id, entity: "PRODUCT", productTypeId: product.typeId, archivedAt: null, variantOption: false }, orderBy: { position: "asc" } }) : []
  const specs = (product?.specValues ?? {}) as Record<string, unknown>
  const mail = buildStockAlertEmail({
    organizationName: context.organization.name,
    recipientName: "Customer name",
    productName: waiting.product.name,
    versionLabel: waiting.variant.label,
    price: waiting.variant.price === null ? null : formatINR(waiting.variant.price, { maximumFractionDigits: 0 }),
    details: fields.flatMap((field) => {
      const value = displayCustomValue({ type: field.type }, specs[field.key])
      return value ? [{ label: field.label, value }] : []
    }),
    imageUrl: product?.images[0] ? `${campaignPublicBase()}/api/product-images/${product.images[0].fileId}` : null,
    available: Math.max(waiting.variant.stock, 1),
    note: cleanNote.data,
    detailsUrl: "#",
    unsubscribeUrl: "#",
    kind: alert.kind,
    oldPrice: alert.oldPrice === null ? null : formatINR(Number(alert.oldPrice), { maximumFractionDigits: 0 }),
  })
  return { ok: true, data: { subject: mail.subject, html: mail.html } }
}
