"use server"

import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { campaignPublicBase, campaignToken } from "@/lib/campaign-delivery"
import { parseCampaignSettings } from "@/lib/campaign-settings"
import { z } from "zod"
import type { ActionResult } from "@/actions/auth"

const shareSchema = z.object({ title: z.string().trim().min(1).max(60), description: z.string().trim().max(150),
  imageUrl: z.union([z.literal(""), z.string().url().refine((url) => /^https?:\/\//i.test(url))]),
})

export async function saveCampaignShare(campaignId: string, input: { title: string; description: string; imageUrl: string }): Promise<ActionResult<{ url: string }>> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can share campaigns" }
  const parsed = shareSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the share title, description, and image URL" }
  const email = await prisma.campaignEmail.findFirst({ where: { campaignId, campaign: { organizationId: organization.id, channel: "EMAIL", status: { in: ["SENT", "COMPLETED", "FAILED"] } } } })
  if (!email) return { ok: false, message: "Send the campaign before sharing it" }
  const settings = parseCampaignSettings(email.settings)
  await prisma.campaignEmail.update({ where: { campaignId }, data: { settings: {
    ...settings, shareTitle: parsed.data.title, shareDescription: parsed.data.description, shareImageUrl: parsed.data.imageUrl,
  } } })
  return { ok: true, data: { url: `${campaignPublicBase()}/campaigns/share/${campaignId}?token=${campaignToken("share", campaignId)}` } }
}
