"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { assignLeadsToCampaign } from "@/lib/queries/campaigns"
import type { ActionResult } from "@/actions/auth"

function requireStaffManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") {
    throw new Error("Only workspace owners and admins can manage campaigns")
  }
}

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  description: z.string().trim().max(2000).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
})

export type CreateCampaignResult = ActionResult<{ id: string }>

export async function createCampaign(_prev: unknown, formData: FormData): Promise<CreateCampaignResult> {
  const { organization, membership } = await requireOrg()
  requireStaffManager(membership.role)

  const parsed = createSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") || undefined,
    startDate: formData.get("startDate") || undefined,
    endDate: formData.get("endDate") || undefined,
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  const campaign = await prisma.campaign.create({
    data: {
      organizationId: organization.id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
    },
  })

  revalidatePath("/dashboard/campaigns")
  return { ok: true, data: { id: campaign.id } }
}

export async function setCampaignStatus(campaignId: string, status: "DRAFT" | "ACTIVE" | "COMPLETED"): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireStaffManager(membership.role)

  const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, organizationId: organization.id } })
  if (!campaign) return { ok: false, message: "Campaign not found" }

  await prisma.campaign.update({ where: { id: campaignId }, data: { status } })

  revalidatePath("/dashboard/campaigns")
  revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true }
}

const bulkAddSchema = z.object({
  campaignId: z.string().min(1),
  stage: z.string().optional(),
  sourceId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
})

export type BulkAddResult = ActionResult<{ count: number }>

/** Manually tags every lead matching the given filters into this campaign. */
export async function bulkAddLeadsToCampaign(_prev: unknown, formData: FormData): Promise<BulkAddResult> {
  const { organization, membership } = await requireOrg()
  requireStaffManager(membership.role)

  const parsed = bulkAddSchema.safeParse({
    campaignId: formData.get("campaignId"),
    stage: formData.get("stage") || undefined,
    sourceId: formData.get("sourceId") || undefined,
    from: formData.get("from") || undefined,
    to: formData.get("to") || undefined,
  })
  if (!parsed.success) return { ok: false, message: "Invalid filters" }

  const campaign = await prisma.campaign.findFirst({
    where: { id: parsed.data.campaignId, organizationId: organization.id },
  })
  if (!campaign) return { ok: false, message: "Campaign not found" }

  const count = await assignLeadsToCampaign(organization.id, parsed.data.campaignId, {
    stage: parsed.data.stage,
    sourceId: parsed.data.sourceId,
    from: parsed.data.from,
    to: parsed.data.to,
  })

  revalidatePath(`/dashboard/campaigns/${parsed.data.campaignId}`)
  revalidatePath("/dashboard/leads")
  return { ok: true, data: { count } }
}

/** Assigns (or clears, if campaignId is null) a single lead's campaign — used by the inline picker on the Leads page. */
export async function setLeadCampaign(leadId: string, campaignId: string | null): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireStaffManager(membership.role)

  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId: organization.id } })
  if (!lead) return { ok: false, message: "Lead not found" }

  if (campaignId) {
    const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, organizationId: organization.id } })
    if (!campaign) return { ok: false, message: "Campaign not found" }
  }

  await prisma.lead.update({ where: { id: leadId }, data: { campaignId } })

  revalidatePath("/dashboard/leads")
  if (campaignId) revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true }
}
