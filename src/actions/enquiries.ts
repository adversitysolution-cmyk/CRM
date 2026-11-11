"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { checkPhone, countryForTimeZone } from "@/lib/phone"
import { checkEnquiryRecord } from "@/lib/enquiries"
import { sendEnquiryLink } from "@/lib/product-finder-service"
import type { ActionResult } from "@/actions/auth"

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can change this list" }

export async function setEnquiryStatus(id: string, status: "OPEN" | "CLOSED"): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.productEnquiry.updateMany({ where: { id, organizationId: context.organization.id }, data: { status, closedAt: status === "CLOSED" ? new Date() : null } })
  if (done.count === 0) return { ok: false, message: "Not found" }
  revalidatePath("/dashboard/interested")
  return { ok: true }
}

export async function resendEnquiryLink(id: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const result = await sendEnquiryLink({ organization: context.organization, id })
  if (!result.ok) return result
  revalidatePath("/dashboard/interested")
  return { ok: true }
}

export async function deleteEnquiry(id: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.productEnquiry.deleteMany({ where: { id, organizationId: context.organization.id } })
  if (done.count === 0) return { ok: false, message: "Not found" }
  revalidatePath("/dashboard/interested")
  return { ok: true }
}

const recordSchema = z.object({ name: z.string().max(200), email: z.string().max(300), phone: z.string().max(60), wants: z.string().max(500), product: z.string().max(200), notes: z.string().max(500) })
const ENQUIRY_IMPORT_CHUNK = 200

export type EnquiryImportResult = { added: number; skipped: number; invalid: number; problems: { index: number; reason: string }[] }

/**
 * Adds people from a file to the Interested list. A product named in the file is matched to your catalogue (by name or SKU), so
 * its stock decides whether they are waiting. Imported people are only ever emailed if you say they agreed to it.
 */
export async function importEnquiries(input: unknown): Promise<ActionResult<EnquiryImportResult>> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = z.object({ records: z.array(recordSchema).min(1).max(ENQUIRY_IMPORT_CHUNK), consentEmail: z.boolean() }).safeParse(input)
  if (!parsed.success) return { ok: false, message: "Those rows could not be read. Try the file again" }
  const { organization } = context
  const country = countryForTimeZone(organization.timezone)
  const products = await prisma.product.findMany({
    where: { organizationId: organization.id, deletedAt: null },
    select: { id: true, name: true, typeId: true, type: { select: { name: true } }, variants: { where: { archivedAt: null }, select: { id: true, sku: true, stockOnHand: true } } },
  })
  const byName = new Map(products.map((product) => [product.name.toLowerCase(), product]))
  const bySku = new Map(products.flatMap((product) => product.variants.flatMap((variant) => (variant.sku ? [[variant.sku.toLowerCase(), { product, variant }] as const] : []))))

  const result: EnquiryImportResult = { added: 0, skipped: 0, invalid: 0, problems: [] }
  for (const [index, record] of parsed.data.records.entries()) {
    const checked = checkEnquiryRecord(record)
    if (!checked.ok) {
      result.invalid++
      result.problems.push({ index, reason: checked.reason })
      continue
    }
    const phone = record.phone.trim() ? checkPhone(record.phone, country) : null
    if (phone && !phone.ok) {
      result.invalid++
      result.problems.push({ index, reason: phone.message })
      continue
    }
    const named = record.product.trim().toLowerCase()
    const hit = named ? (bySku.get(named) ?? (byName.has(named) ? { product: byName.get(named)!, variant: null } : null)) : null
    const variants = hit ? (hit.variant ? [hit.variant] : hit.product.variants) : []
    const outcome = !hit ? "NOT_IN_CATALOGUE" : variants.some((variant) => variant.stockOnHand > 0) ? "IN_STOCK" : "OUT_OF_STOCK"
    const wantText = [hit ? hit.product.name : record.product.trim(), record.wants.trim()].filter(Boolean).join(": ").slice(0, 300)
    const existing = await prisma.productEnquiry.findFirst({ where: { organizationId: organization.id, emailNormalized: checked.email, wantText, status: "OPEN" }, select: { id: true } })
    if (existing) {
      result.skipped++
      result.problems.push({ index, reason: "Already on the list, skipped" })
      continue
    }
    await prisma.productEnquiry.create({
      data: {
        organizationId: organization.id,
        source: "IMPORT",
        name: record.name.trim() || null,
        email: checked.email,
        emailNormalized: checked.email,
        phone: phone?.ok ? phone.e164 : null,
        typeId: hit?.product.typeId ?? null,
        typeName: hit?.product.type?.name ?? null,
        wantText,
        outcome,
        productId: hit?.product.id ?? null,
        productName: hit?.product.name ?? null,
        variantIds: variants.map((variant) => variant.id).slice(0, 50),
        consentEmail: parsed.data.consentEmail,
        notes: record.notes.trim() || null,
      },
    })
    result.added++
  }
  revalidatePath("/dashboard/interested")
  return { ok: true, data: result }
}
