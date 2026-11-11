"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { Prisma } from "@prisma/client"
import { normalizeSharedCode, offerInputSchema, offerWindow, parseMaxRedemptions } from "@/lib/offer"
import { MAX_SEND_PER_ACTION } from "@/lib/stock-alert"
import { emailOfferCode, issueOfferCode, lookupOfferCode, redeemOfferCode, redeemSharedOffer } from "@/lib/offers"
import { loadWaiting } from "@/lib/stock-alerts"
import type { ActionResult } from "@/actions/auth"

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can manage offers" }

export async function saveOffer(input: unknown): Promise<ActionResult<{ id: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const { organization, user } = context
  const parsed = offerInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the offer and try again" }
  const data = parsed.data
  const max = parseMaxRedemptions(data.maxRedemptions)
  if (max === undefined) return { ok: false, message: "The limit must be a whole number, or left empty" }
  const window = offerWindow(data.startsOn, data.endsOn, organization.timezone)

  // Only products that really belong to this company can be chosen.
  const products = data.productIds.length ? await prisma.product.findMany({ where: { organizationId: organization.id, deletedAt: null, id: { in: data.productIds } }, select: { id: true } }) : []
  const shared = data.codeType === "SHARED" ? normalizeSharedCode(data.sharedCode) : null
  if (shared) {
    // A shared code must not look like a personal code someone already holds.
    const personal = shared.length === 8 ? `${shared.slice(0, 4)}-${shared.slice(4)}` : null
    if (personal && (await prisma.offerCode.findFirst({ where: { organizationId: organization.id, code: personal }, select: { id: true } })))
      return { ok: false, message: "That code is already in use. Choose another" }
  }
  const fields = { name: data.name, benefit: data.benefit, terms: data.terms, startsAt: window.startsAt, endsAt: window.endsAt, maxRedemptions: max, productIds: products.map((product) => product.id), status: data.status, sharedCode: shared, oncePerCustomer: data.oncePerCustomer }
  try {
    if (data.id) {
      // Switching between personal and shared after codes or uses exist would leave them meaningless.
      const current = await prisma.offer.findFirst({ where: { id: data.id, organizationId: organization.id, status: { not: "ARCHIVED" } }, select: { codeType: true, _count: { select: { codes: true, redemptions: true } } } })
      if (!current) return { ok: false, message: "Offer not found" }
      if (current.codeType !== data.codeType && current._count.codes + current._count.redemptions > 0) return { ok: false, message: "This offer has already been given out, so its code type cannot change. Create a new offer instead" }
      await prisma.offer.update({ where: { id: data.id }, data: { ...fields, codeType: data.codeType } })
      revalidatePath("/dashboard/offers")
      return { ok: true, data: { id: data.id } }
    }
    const created = await prisma.offer.create({ data: { ...fields, codeType: data.codeType, organizationId: organization.id, createdById: user.id }, select: { id: true } })
    revalidatePath("/dashboard/offers")
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, message: "Another offer already uses that code. Choose a different one" }
    throw error
  }
}

export async function setOfferStatus(offerId: string, status: "ACTIVE" | "PAUSED" | "ARCHIVED"): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.offer.updateMany({ where: { id: offerId, organizationId: context.organization.id }, data: { status } })
  if (done.count === 0) return { ok: false, message: "Offer not found" }
  revalidatePath("/dashboard/offers")
  return { ok: true }
}

const noteSchema = z.string().trim().max(300).default("")

/** Gives one customer their own code for an offer, and emails it if asked. Nothing is emailed unless you tick the box. */
export async function giveOffer(input: unknown): Promise<ActionResult<{ code: string; emailed: boolean; emailMessage?: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = z.object({ leadId: z.string().min(1), offerId: z.string().min(1), sendEmail: z.boolean().default(false), note: noteSchema }).safeParse(input)
  if (!parsed.success) return { ok: false, message: "Choose an offer" }
  const { organization, user } = context
  const issued = await issueOfferCode({ organizationId: organization.id, offerId: parsed.data.offerId, leadId: parsed.data.leadId, issuedById: user.id })
  if (!issued.ok) return { ok: false, message: issued.message }
  let emailed = false
  let emailMessage: string | undefined
  if (parsed.data.sendEmail) {
    const sent = await emailOfferCode({ organization, user, codeId: issued.id, kind: "OFFER", note: parsed.data.note || null })
    emailed = sent.ok
    if (!sent.ok) emailMessage = sent.message
  }
  revalidatePath(`/dashboard/calls/${parsed.data.leadId}`)
  revalidatePath("/dashboard/offers")
  return { ok: true, data: { code: issued.code, emailed, emailMessage } }
}

/**
 * After something sold out: tells the people who asked about it, sorry, with an offer of their own to make up for it.
 * Only possible while the version is out of stock, only to people who can be emailed, and once per person per alert.
 */
export async function sendApologies(input: unknown): Promise<ActionResult<{ sent: number; skipped: number; failed: number }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = z.object({ alertId: z.string().min(1), offerId: z.string().min(1), leadIds: z.array(z.string().min(1)).min(1).max(MAX_SEND_PER_ACTION), note: noteSchema }).safeParse(input)
  if (!parsed.success) return { ok: false, message: `Choose an offer and between 1 and ${MAX_SEND_PER_ACTION} people` }
  const { organization, user } = context
  const alert = await prisma.stockAlert.findFirst({ where: { id: parsed.data.alertId, organizationId: organization.id }, select: { id: true, variantId: true } })
  if (!alert) return { ok: false, message: "Alert not found" }
  const waiting = await loadWaiting(organization.id, alert.variantId, organization.timezone)
  if (!waiting) return { ok: false, message: "Product not found" }
  if (waiting.variant.stock > 0) return { ok: false, message: "It is still in stock. Use the back-in-stock alert instead of an apology" }

  // Offers are given to customers in LeadHub; people who only asked through a QR code are not offered a personal code.
  const allowed = new Map(waiting.people.filter((person) => person.state !== "blocked" && !person.leadId.startsWith("enq:")).map((person) => [person.leadId, person]))
  const title = `${waiting.product.name}${waiting.variant.label ? ` (${waiting.variant.label})` : ""}`
  let sent = 0
  let failed = 0
  let skipped = 0
  for (const leadId of parsed.data.leadIds) {
    if (!allowed.has(leadId)) {
      skipped++
      continue
    }
    const issued = await issueOfferCode({ organizationId: organization.id, offerId: parsed.data.offerId, leadId, issuedById: user.id, source: "APOLOGY", alertId: alert.id })
    if (!issued.ok) return { ok: false, message: issued.message }
    if (issued.alreadyHad) {
      skipped++
      continue
    }
    const result = await emailOfferCode({ organization, user, codeId: issued.id, kind: "APOLOGY", productTitle: title, note: parsed.data.note || null })
    if (result.ok) sent++
    else failed++
  }
  revalidatePath(`/dashboard/products/alerts/${alert.id}`)
  revalidatePath("/dashboard/offers")
  return { ok: true, data: { sent, skipped, failed } }
}

export type CheckedCode = {
  kind: "personal" | "shared"
  /** The id of the personal code, or of the offer for a shared one. */
  targetId: string
  code: string
  state: string
  title: string
  detail: string
  offerName: string
  benefit: string
  terms: string
  person: string
  canRedeem: boolean
  usedAt: string | null
  usedCount: number | null
  oncePerCustomer: boolean
}

/** Looks a code up for the counter. Owners and admins only, because it can reveal who a code was given to. */
export async function checkCode(input: unknown): Promise<ActionResult<CheckedCode>> {
  const context = await requireManager()
  if (!context) return DENIED
  const text = z.string().max(40).safeParse(input)
  if (!text.success) return { ok: false, message: "Enter the code" }
  const result = await lookupOfferCode(context.organization, text.data)
  if (!result.found) return { ok: false, message: result.message }
  const { check } = result
  if (result.kind === "shared") {
    const { offer } = result
    return { ok: true, data: { kind: "shared", targetId: offer.id, code: offer.sharedCode ?? "", state: check.state, title: check.title, detail: check.detail, offerName: offer.name, benefit: offer.benefit, terms: offer.terms, person: "Anyone with the code", canRedeem: check.state === "valid", usedAt: null, usedCount: result.usedCount, oncePerCustomer: offer.oncePerCustomer } }
  }
  const { row } = result
  return {
    ok: true,
    data: { kind: "personal", targetId: row.id, code: row.code, state: check.state, title: check.title, detail: check.detail, offerName: row.offer.name, benefit: row.offer.benefit, terms: row.offer.terms, person: row.lead ? (row.lead.name ?? row.lead.email ?? row.lead.phone ?? "Customer") : "Not linked to a customer", canRedeem: check.state === "valid", usedAt: row.redeemedAt ? row.redeemedAt.toISOString() : null, usedCount: null, oncePerCustomer: false },
  }
}

export async function markCodeUsed(codeId: string, note: unknown): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const cleanNote = z.string().trim().max(200).default("").safeParse(note)
  const result = await redeemOfferCode({ organization: context.organization, userId: context.user.id, codeId, note: cleanNote.success ? cleanNote.data || null : null })
  revalidatePath("/dashboard/offers")
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}

/** Records one use of a shared code, optionally against a customer. */
export async function markSharedCodeUsed(offerId: string, leadId: string | null, note: unknown): Promise<ActionResult<{ usedCount: number }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const cleanNote = z.string().trim().max(200).default("").safeParse(note)
  const result = await redeemSharedOffer({ organization: context.organization, userId: context.user.id, offerId, leadId, note: cleanNote.success ? cleanNote.data || null : null })
  revalidatePath("/dashboard/offers")
  return result.ok ? { ok: true, data: { usedCount: result.usedCount ?? 0 } } : { ok: false, message: result.message }
}

export async function voidCode(codeId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.offerCode.updateMany({ where: { id: codeId, organizationId: context.organization.id, status: "ISSUED" }, data: { status: "VOID" } })
  if (done.count === 0) return { ok: false, message: "Only a code that has not been used can be cancelled" }
  revalidatePath("/dashboard/offers")
  return { ok: true }
}
