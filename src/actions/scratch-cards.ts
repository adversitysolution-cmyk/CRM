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

/** Only one campaign issues cards at a time, so a customer never has to wonder which card they were given. */
async function otherActiveCampaign(organizationId: string, exceptId: string | null) {
  return prisma.scratchCardCampaign.findFirst({
    where: { organizationId, status: "ACTIVE", ...(exceptId ? { id: { not: exceptId } } : {}) },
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
  if (data.status === "ACTIVE" && (await otherActiveCampaign(organization.id, data.id ?? null)))
    return { ok: false, message: "Another campaign is already active. Pause it first, then make this one active" }
  const window = scratchWindow(data.startsOn, data.endsOn, organization.timezone)
  const fields = {
    name: data.name,
    headline: data.headline,
    prize: data.prize,
    terms: data.terms,
    discountType: data.discountType,
    // The single value is kept in step with the range's top end, for anything that still reads it.
    discountValue: data.discountMax,
    discountMin: data.discountMin,
    discountMax: data.discountMax,
    theme: data.theme,
    startsAt: window.startsAt,
    endsAt: window.endsAt,
    status: data.status,
  }
  if (data.id) {
    const done = await prisma.scratchCardCampaign.updateMany({ where: { id: data.id, organizationId: organization.id }, data: fields })
    if (done.count === 0) return { ok: false, message: "Campaign not found" }
    revalidatePath("/dashboard/scratch-cards")
    return { ok: true, data: { id: data.id } }
  }
  const created = await prisma.scratchCardCampaign.create({ data: { ...fields, organizationId: organization.id, createdById: user.id }, select: { id: true } })
  revalidatePath("/dashboard/scratch-cards")
  return { ok: true, data: { id: created.id } }
}

export async function setScratchCampaignStatus(campaignId: string, status: "ACTIVE" | "PAUSED" | "ARCHIVED"): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  if (status === "ACTIVE" && (await otherActiveCampaign(context.organization.id, campaignId)))
    return { ok: false, message: "Another campaign is already active. Pause it first, then make this one active" }
  const done = await prisma.scratchCardCampaign.updateMany({ where: { id: campaignId, organizationId: context.organization.id }, data: { status } })
  if (done.count === 0) return { ok: false, message: "Campaign not found" }
  revalidatePath("/dashboard/scratch-cards")
  return { ok: true }
}

const previewInput = z.object({ code: z.string().trim().max(40), leadId: z.string().min(1), saleTotal: z.number().nullable() })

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
  const result = await previewScratchCard({ organization: context.organization, code, leadId: parsed.data.leadId, saleTotal: parsed.data.saleTotal })
  if (!result.ok) return { ok: false, message: result.message }
  return { ok: true, data: { code, campaignName: result.campaignName, prize: result.prize, discountType: result.discountType, discountValue: result.discountValue, discount: result.discount, newTotal: result.newTotal } }
}
