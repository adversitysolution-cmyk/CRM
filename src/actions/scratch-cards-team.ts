"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { campaignPublicBase, campaignToken } from "@/lib/campaign-delivery"
import { giveScratchCardForLead, ScratchCardError } from "@/lib/scratch-cards"
import type { ActionResult } from "@/actions/auth"

const schema = z.object({ leadId: z.string().min(1), budget: z.union([z.string(), z.number()]).transform((value) => Number(String(value).replace(/[,\s]/g, ""))) })

export type GivenCard = { code: string; prize: string; campaignName: string; link: string; alreadyHad: boolean }

/**
 * A telecaller gives a scratch card to a customer they own, from the customer's page. The customer's budget picks the tier. Managers
 * can do it for any customer in the company.
 */
export async function giveScratchCard(input: unknown): Promise<ActionResult<GivenCard>> {
  const context = await requireOrg()
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Enter the customer's budget" }
  const { leadId, budget } = parsed.data
  if (!Number.isFinite(budget) || budget <= 0 || budget > 100_000_000) return { ok: false, message: "Enter the customer's budget in rupees" }
  const manager = context.membership.role === "OWNER" || context.membership.role === "ADMIN"
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId: context.organization.id, ...(manager ? {} : { assignedToId: context.user.id }) }, select: { id: true } })
  if (!lead) return { ok: false, message: "This customer is not assigned to you" }
  try {
    const card = await giveScratchCardForLead({ organizationId: context.organization.id, leadId, budget, issuedById: context.user.id })
    const campaign = await prisma.scratchCard.findUnique({ where: { id: card.id }, select: { campaign: { select: { name: true } } } })
    revalidatePath(`/dashboard/calls/${leadId}`)
    revalidatePath("/dashboard/scratch-cards")
    return {
      ok: true,
      data: {
        code: card.code,
        prize: card.prize,
        campaignName: campaign?.campaign.name ?? "",
        link: `${campaignPublicBase()}/sc/${card.id}?token=${campaignToken("scratch-view", card.id)}`,
        alreadyHad: card.alreadyHad,
      },
    }
  } catch (error) {
    if (error instanceof ScratchCardError) return { ok: false, message: error.message }
    throw error
  }
}
