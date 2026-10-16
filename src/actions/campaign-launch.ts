"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { dispatchCampaignBatch, prepareEmailCampaign } from "@/lib/campaign-send"
import type { ActionResult } from "@/actions/auth"

function manager(role: string) { if (role !== "OWNER" && role !== "ADMIN") throw new Error("Only workspace owners and admins can send campaigns") }

export async function launchEmailCampaign(campaignId: string, scheduledIso?: string): Promise<ActionResult<{ recipients: number; scheduled: boolean }>> {
  const { organization, membership } = await requireOrg()
  manager(membership.role)
  if (!process.env.CRON_SECRET?.trim()) return { ok: false, message: "Campaign delivery is not configured. Ask an administrator to set CRON_SECRET and start the campaign worker." }
  let scheduledAt: Date | undefined
  if (scheduledIso) {
    scheduledAt = new Date(scheduledIso)
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) return { ok: false, message: "Choose a future date and time" }
  }
  try {
    const data = await prepareEmailCampaign(organization.id, organization.timezone, campaignId, scheduledAt)
    if (!scheduledAt) await dispatchCampaignBatch(campaignId)
    revalidatePath("/dashboard/campaigns")
    revalidatePath(`/dashboard/campaigns/${campaignId}`)
    return { ok: true, data }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not start campaign" }
  }
}

export async function changeEmailCampaignState(campaignId: string, next: "PAUSED" | "SENDING" | "CANCELLED"): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  manager(membership.role)
  const from = next === "PAUSED" ? ["SENDING"] as const : next === "SENDING" ? ["PAUSED"] as const : ["SCHEDULED", "PAUSED"] as const
  const result = await prisma.campaign.updateMany({ where: { id: campaignId, organizationId: organization.id, channel: "EMAIL", status: { in: [...from] } }, data: {
    status: next, ...(next === "CANCELLED" ? { completedAt: new Date() } : {}),
  } })
  if (!result.count) return { ok: false, message: "This campaign cannot change to that state" }
  if (next === "CANCELLED") await prisma.campaignRecipient.updateMany({ where: { campaignId, status: "PENDING" }, data: { status: "SKIPPED", lastError: "Campaign cancelled" } })
  if (next === "SENDING") await dispatchCampaignBatch(campaignId)
  revalidatePath("/dashboard/campaigns")
  revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true }
}
