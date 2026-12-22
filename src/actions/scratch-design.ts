"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { ImageError } from "@/lib/storage/image"
import { deleteStoredFile, saveImage } from "@/lib/stored-files"
import { scratchDesignSchema } from "@/lib/scratch-design"
import type { ActionResult } from "@/actions/auth"

const DENIED = { ok: false as const, message: "Only owners and admins can design scratch cards" }

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}

/** Stores a background photo or logo for a campaign. The file is only attached to the campaign when the design is saved. */
export async function uploadScratchImage(formData: FormData): Promise<ActionResult<{ fileId: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose an image" }
  const campaignId = String(formData.get("campaignId") ?? "")
  const campaign = await prisma.scratchCardCampaign.findFirst({ where: { id: campaignId, organizationId: context.organization.id }, select: { id: true } })
  if (!campaign) return { ok: false, message: "Campaign not found" }
  try {
    const stored = await saveImage(context.organization.id, Buffer.from(await file.arrayBuffer()))
    return { ok: true, data: { fileId: stored.id } }
  } catch (error) {
    if (error instanceof ImageError) return { ok: false, message: error.message }
    throw error
  }
}

const saveInput = z.object({
  campaignId: z.string().min(1),
  design: z.unknown(),
  backgroundFileId: z.string().nullable(),
  logoFileId: z.string().nullable(),
})

/** Saves the card's look. Owners and admins only. Replaced or removed images are deleted from storage. */
export async function saveScratchDesign(input: unknown): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = saveInput.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the design and try again" }
  const { campaignId, backgroundFileId, logoFileId } = parsed.data
  const design = scratchDesignSchema.safeParse(parsed.data.design)
  if (!design.success) return { ok: false, message: design.error.issues[0]?.message ?? "Check the design and try again" }
  const campaign = await prisma.scratchCardCampaign.findFirst({ where: { id: campaignId, organizationId: context.organization.id }, select: { backgroundFileId: true, logoFileId: true } })
  if (!campaign) return { ok: false, message: "Campaign not found" }
  // An image can only be attached if it belongs to this company.
  for (const fileId of [backgroundFileId, logoFileId]) {
    if (fileId && !(await prisma.storedFile.findFirst({ where: { id: fileId, organizationId: context.organization.id }, select: { id: true } })))
      return { ok: false, message: "That image was not found. Upload it again" }
  }
  await prisma.scratchCardCampaign.update({ where: { id: campaignId }, data: { design: design.data, backgroundFileId, logoFileId } })
  const replaced = [campaign.backgroundFileId, campaign.logoFileId].filter((id): id is string => !!id && id !== backgroundFileId && id !== logoFileId)
  for (const id of replaced) await deleteStoredFile(id)
  revalidatePath(`/dashboard/scratch-cards/${campaignId}`)
  revalidatePath(`/dashboard/scratch-cards/${campaignId}/design`)
  return { ok: true }
}
