"use server"

import { gate } from "@/lib/setup-gate"
import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import type { ActionResult } from "@/actions/auth"

function requireCampaignManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") throw new Error("Only workspace owners and admins can manage campaigns")
}

const nameSchema = z.string().trim().min(1, "Enter a name").max(120, "Use 120 characters or fewer")
const idSchema = z.string().min(1)
const draftSchema = z.object({
  name: nameSchema,
  folderId: z.string().optional(),
  tagIds: z.array(idSchema).max(20),
})

export type CreateCampaignResult = ActionResult<{ id: string }>

export async function createCampaign(_prev: unknown, formData: FormData): Promise<CreateCampaignResult> {
  const { organization, membership } = await requireOrg()
  requireCampaignManager(membership.role)
  const parsed = draftSchema.safeParse({
    name: formData.get("name"),
    folderId: formData.get("folderId") || undefined,
    tagIds: formData.getAll("tagIds"),
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  const blocked = await gate(organization, ["email"])
  if (blocked) return blocked

  const { name, folderId } = parsed.data
  const tagIds = [...new Set(parsed.data.tagIds)]
  if (folderId && !(await prisma.campaignFolder.findFirst({ where: { id: folderId, organizationId: organization.id } }))) {
    return { ok: false, message: "Folder not found" }
  }
  if (tagIds.length) {
    const count = await prisma.campaignTag.count({ where: { organizationId: organization.id, id: { in: tagIds } } })
    if (count !== tagIds.length) return { ok: false, message: "One or more tags were not found" }
  }

  const campaign = await prisma.campaign.create({
    data: {
      organizationId: organization.id,
      channel: "EMAIL",
      name,
      folderId: folderId ?? null,
      email: { create: {} },
      tags: { create: tagIds.map((tagId) => ({ tagId })) },
    },
    select: { id: true },
  })
  revalidatePath("/dashboard/campaigns")
  return { ok: true, data: { id: campaign.id } }
}

export async function createCampaignFolder(_prev: unknown, formData: FormData): Promise<ActionResult<{ id: string }>> {
  const { organization, membership } = await requireOrg()
  requireCampaignManager(membership.role)
  const parsed = nameSchema.safeParse(formData.get("name"))
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message }
  const exists = await prisma.campaignFolder.findFirst({ where: { organizationId: organization.id, name: { equals: parsed.data, mode: "insensitive" } } })
  if (exists) return { ok: false, message: "A folder with this name already exists" }
  const folder = await prisma.campaignFolder.create({ data: { organizationId: organization.id, name: parsed.data }, select: { id: true } })
  revalidatePath("/dashboard/campaigns")
  return { ok: true, data: { id: folder.id } }
}

export async function createCampaignTag(_prev: unknown, formData: FormData): Promise<ActionResult<{ id: string }>> {
  const { organization, membership } = await requireOrg()
  requireCampaignManager(membership.role)
  const parsed = nameSchema.safeParse(formData.get("name"))
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message }
  const exists = await prisma.campaignTag.findFirst({ where: { organizationId: organization.id, name: { equals: parsed.data, mode: "insensitive" } } })
  if (exists) return { ok: false, message: "A tag with this name already exists" }
  const tag = await prisma.campaignTag.create({ data: { organizationId: organization.id, name: parsed.data }, select: { id: true } })
  revalidatePath("/dashboard/campaigns")
  return { ok: true, data: { id: tag.id } }
}

export async function updateCampaignOrganization(campaignId: string, data: { name: string; folderId: string | null; tagIds: string[] }): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireCampaignManager(membership.role)
  const parsed = draftSchema.safeParse({ name: data.name, folderId: data.folderId || undefined, tagIds: data.tagIds })
  if (!parsed.success) return { ok: false, message: "Check the campaign details" }
  const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, organizationId: organization.id, channel: "EMAIL" }, select: { id: true } })
  if (!campaign) return { ok: false, message: "Campaign not found" }
  if (parsed.data.folderId && !(await prisma.campaignFolder.findFirst({ where: { id: parsed.data.folderId, organizationId: organization.id } }))) {
    return { ok: false, message: "Folder not found" }
  }
  const tagIds = [...new Set(parsed.data.tagIds)]
  if (tagIds.length && await prisma.campaignTag.count({ where: { id: { in: tagIds }, organizationId: organization.id } }) !== tagIds.length) {
    return { ok: false, message: "One or more tags were not found" }
  }
  await prisma.campaign.update({
    where: { id: campaign.id },
    data: {
      name: parsed.data.name,
      folderId: parsed.data.folderId ?? null,
      tags: { deleteMany: {}, create: tagIds.map((tagId) => ({ tagId })) },
    },
  })
  revalidatePath("/dashboard/campaigns")
  revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true }
}

export async function duplicateCampaign(campaignId: string): Promise<ActionResult<{ id: string }>> {
  const { organization, membership } = await requireOrg()
  requireCampaignManager(membership.role)
  const original = await prisma.campaign.findFirst({
    where: { id: campaignId, organizationId: organization.id, channel: "EMAIL" },
    include: { tags: true, email: true },
  })
  if (!original) return { ok: false, message: "Campaign not found" }
  const copy = await prisma.campaign.create({
    data: {
      organizationId: organization.id,
      channel: "EMAIL",
      name: `${original.name} (copy)`.slice(0, 120),
      folderId: original.folderId,
      tags: { create: original.tags.map((link) => ({ tagId: link.tagId })) },
      email: { create: original.email ? {
        senderId: original.email.senderId,
        senderName: original.email.senderName,
        senderEmail: original.email.senderEmail,
        replyToEmail: original.email.replyToEmail,
        subject: original.email.subject,
        previewText: original.email.previewText,
        editorType: original.email.editorType,
        audience: original.email.audience ?? {},
        design: original.email.design ?? undefined,
        html: original.email.html,
        text: original.email.text,
        settings: original.email.settings ?? {},
      } : {} },
    },
    select: { id: true },
  })
  revalidatePath("/dashboard/campaigns")
  return { ok: true, data: { id: copy.id } }
}
