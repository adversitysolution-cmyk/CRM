"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { scratchCampaignInputSchema, scratchWindow } from "@/lib/scratch-card"
import { parseScratchCode, previewScratchCard } from "@/lib/scratch-cards"
import type { ActionResult } from "@/actions/auth"

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can manage scratch cards" }

/**
 * Only one general campaign (no product) issues cards at a time, so a customer never has to wonder which card they were given.
 * A campaign for one product runs alongside it.
 */
async function otherActiveGeneralCampaign(organizationId: string, exceptId: string | null) {
  return prisma.scratchCardCampaign.findFirst({
    where: { organizationId, status: "ACTIVE", productId: null, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  })
}

export async function saveScratchCampaign(input: unknown): Promise<ActionResult<{ id: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const { organization, user } = context
  const parsed = scratchCampaignInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the campaign and try again" }
  const data = parsed.data

  // A product campaign must be for one of this company's own products.
  let productId: string | null = null
  if (data.productId) {
    const product = await prisma.product.findFirst({ where: { id: data.productId, organizationId: organization.id, deletedAt: null }, select: { id: true } })
    if (!product) return { ok: false, message: "That product was not found" }
    productId = product.id
  }
  if (data.status === "ACTIVE" && !productId && (await otherActiveGeneralCampaign(organization.id, data.id ?? null)))
    return { ok: false, message: "Another campaign is already active. Pause it first, then make this one active" }

  const window = scratchWindow(data.startsOn, data.endsOn, organization.timezone)
  const hasTiers = data.tiers.length > 0
  const fields = {
    name: data.name,
    headline: data.headline,
    prize: data.prize,
    terms: data.terms,
    discountType: data.discountType,
    // With budget tiers the single range is not used; the top of the largest tier is kept so older code still reads a value.
    discountValue: hasTiers ? Math.max(...data.tiers.map((tier) => Number(tier.discountMax))) : Number(data.discountMax),
    discountMin: hasTiers ? null : Number(data.discountMin),
    discountMax: hasTiers ? null : Number(data.discountMax),
    theme: data.theme,
    productId,
    startsAt: window.startsAt,
    endsAt: window.endsAt,
    status: data.status,
  }
  const tiers = data.tiers.map((tier, position) => ({
    budgetMin: Number(tier.budgetMin),
    budgetMax: Number(tier.budgetMax),
    discountMin: Number(tier.discountMin),
    discountMax: Number(tier.discountMax),
    position,
  }))

  if (data.id) {
    const current = await prisma.scratchCardCampaign.findFirst({ where: { id: data.id, organizationId: organization.id }, select: { id: true } })
    if (!current) return { ok: false, message: "Campaign not found" }
    await prisma.$transaction(async (tx) => {
      await tx.scratchCardCampaign.update({ where: { id: data.id! }, data: fields })
      // Replacing the tiers only changes future cards. Cards already given keep the discount they were drawn with.
      await tx.scratchCardTier.deleteMany({ where: { campaignId: data.id! } })
      if (tiers.length) await tx.scratchCardTier.createMany({ data: tiers.map((tier) => ({ ...tier, organizationId: organization.id, campaignId: data.id! })) })
    })
    revalidatePath("/dashboard/scratch-cards")
    return { ok: true, data: { id: data.id } }
  }
  const created = await prisma.$transaction(async (tx) => {
    const campaign = await tx.scratchCardCampaign.create({ data: { ...fields, organizationId: organization.id, createdById: user.id }, select: { id: true } })
    if (tiers.length) await tx.scratchCardTier.createMany({ data: tiers.map((tier) => ({ ...tier, organizationId: organization.id, campaignId: campaign.id })) })
    return campaign
  })
  revalidatePath("/dashboard/scratch-cards")
  return { ok: true, data: { id: created.id } }
}

export async function setScratchCampaignStatus(campaignId: string, status: "ACTIVE" | "PAUSED" | "ARCHIVED"): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const campaign = await prisma.scratchCardCampaign.findFirst({ where: { id: campaignId, organizationId: context.organization.id }, select: { productId: true } })
  if (!campaign) return { ok: false, message: "Campaign not found" }
  if (status === "ACTIVE" && !campaign.productId && (await otherActiveGeneralCampaign(context.organization.id, campaignId)))
    return { ok: false, message: "Another campaign is already active. Pause it first, then make this one active" }
  await prisma.scratchCardCampaign.updateMany({ where: { id: campaignId, organizationId: context.organization.id }, data: { status } })
  revalidatePath("/dashboard/scratch-cards")
  return { ok: true }
}

const previewInput = z.object({ code: z.string().trim().max(40), leadId: z.string().min(1), variantId: z.string().min(1), saleTotal: z.number().nullable() })

export type ScratchPreview = {
  code: string
  campaignName: string
  prize: string
  discountType: "PERCENT" | "AMOUNT"
  discountValue: number
  discount: number
  newTotal: number | null
}

/** Billing: shows what a card or coupon would take off this sale, before anything is saved. Owners and admins only. */
export async function previewScratchCode(input: unknown): Promise<ActionResult<ScratchPreview>> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = previewInput.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Enter the code" }
  const code = parseScratchCode(parsed.data.code)
  if (!code) return { ok: false, message: "That does not look like a card or coupon code. Check it and try again" }
  // The product comes from the version being sold, so a card for one product cannot be previewed against another.
  const version = await prisma.productVariant.findFirst({ where: { id: parsed.data.variantId, product: { organizationId: context.organization.id, deletedAt: null } }, select: { product: { select: { id: true } } } })
  if (!version) return { ok: false, message: "That version was not found" }
  const result = await previewScratchCard({ organization: context.organization, code, leadId: parsed.data.leadId, productId: version.product.id, saleTotal: parsed.data.saleTotal })
  if (!result.ok) return { ok: false, message: result.message }
  return { ok: true, data: { code, campaignName: result.campaignName, prize: result.prize, discountType: result.discountType, discountValue: result.discountValue, discount: result.discount, newTotal: result.newTotal } }
}
