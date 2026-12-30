"use server"

import { createHmac, randomInt, timingSafeEqual } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { requireOrg } from "@/lib/auth"
import { emailSendingConfigured, sendMail } from "@/lib/mailer"
import { escapeHtml } from "@/lib/html"
import { getOrgLeads, previewAudience, searchOrgLeads } from "@/lib/audience-preview"
import { type AudienceSelection } from "@/lib/campaign-audience-schema"
import { designSchema, type EmailDesign } from "@/lib/campaign-design"
import { compileEmailDesign } from "@/lib/campaign-design-compile"
import { campaignSettingsSchema, type CampaignSettings } from "@/lib/campaign-settings"
import { rateLimit } from "@/lib/rate-limit"
import type { ActionResult } from "@/actions/auth"

function assertManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") throw new Error("Only workspace owners and admins can edit campaigns")
}

async function requireDraft(campaignId: string, organizationId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, organizationId, channel: "EMAIL", status: "DRAFT" }, select: { id: true },
  })
  return campaign
}

const senderSchema = z.object({ name: z.string().trim().min(1).max(120).refine((value) => !/[\r\n]/.test(value)), email: z.string().trim().email().max(254) })

export async function createCampaignSender(input: { name: string; email: string }): Promise<ActionResult<{ id: string }>> {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  const parsed = senderSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Enter a sender name and valid email address" }
  const email = parsed.data.email.toLowerCase()
  const existing = await prisma.campaignSender.findFirst({ where: { organizationId: organization.id, email } })
  if (existing) return { ok: false, message: "This sender already exists" }
  const sender = await prisma.campaignSender.create({ data: { organizationId: organization.id, name: parsed.data.name, email }, select: { id: true } })
  revalidatePath("/dashboard/campaigns")
  return { ok: true, data: { id: sender.id } }
}

function codeHash(senderId: string, code: string) {
  return createHmac("sha256", env.ENCRYPTION_KEY).update(`${senderId}:${code}`).digest("hex")
}

export async function requestSenderVerification(senderId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  const sender = await prisma.campaignSender.findFirst({ where: { id: senderId, organizationId: organization.id } })
  if (!sender) return { ok: false, message: "Sender not found" }
  if (sender.verifiedAt) return { ok: false, message: "This sender is already verified" }
  if (sender.verificationRequestedAt && Date.now() - sender.verificationRequestedAt.getTime() < 60_000) {
    return { ok: false, message: "Wait a minute before requesting another code" }
  }
  const code = String(randomInt(0, 100_000_000)).padStart(8, "0")
  const hash = codeHash(sender.id, code)
  const requestedAt = new Date()
  const reserved = await prisma.campaignSender.updateMany({
    where: { id: sender.id, organizationId: organization.id, verifiedAt: null, OR: [
      { verificationRequestedAt: null }, { verificationRequestedAt: { lte: new Date(requestedAt.getTime() - 60_000) } },
    ] },
    data: { verificationCodeHash: hash, verificationExpiresAt: new Date(requestedAt.getTime() + 15 * 60_000),
      verificationRequestedAt: requestedAt, verificationAttempts: 0 },
  })
  if (!reserved.count) return { ok: false, message: "Wait a minute before requesting another code" }
  const result = await sendMail({
    to: sender.email,
    subject: "Verify your LeadHub campaign sender",
    text: `Your LeadHub sender verification code is ${code}. It expires in 15 minutes. If you did not request this, you can ignore this email.`,
    html: `<p>Your LeadHub sender verification code is <strong>${escapeHtml(code)}</strong>.</p><p>It expires in 15 minutes. If you did not request this, you can ignore this email.</p>`,
  })
  if (!result.ok) {
    await prisma.campaignSender.updateMany({ where: { id: sender.id, verificationCodeHash: hash }, data: {
      verificationCodeHash: null, verificationExpiresAt: null, verificationRequestedAt: null,
    } })
    return { ok: false, message: result.message }
  }
  return { ok: true }
}

export async function verifyCampaignSender(senderId: string, code: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  const sender = await prisma.campaignSender.findFirst({ where: { id: senderId, organizationId: organization.id } })
  if (!sender) return { ok: false, message: "Sender not found" }
  if (sender.verifiedAt) return { ok: true }
  if (!sender.verificationCodeHash || !sender.verificationExpiresAt || sender.verificationExpiresAt < new Date()) {
    return { ok: false, message: "The code expired. Request a new one" }
  }
  if (sender.verificationAttempts >= 5) return { ok: false, message: "Too many attempts. Request a new code" }
  if (!/^\d{8}$/.test(code)) return { ok: false, message: "Enter the 8-digit code" }
  const expected = Buffer.from(sender.verificationCodeHash, "hex")
  const actual = Buffer.from(codeHash(sender.id, code), "hex")
  if (!timingSafeEqual(expected, actual)) {
    await prisma.campaignSender.update({ where: { id: sender.id }, data: { verificationAttempts: { increment: 1 } } })
    return { ok: false, message: "That code did not match" }
  }
  await prisma.campaignSender.update({ where: { id: sender.id }, data: {
    verifiedAt: new Date(), verificationCodeHash: null, verificationExpiresAt: null, verificationAttempts: 0,
  } })
  revalidatePath("/dashboard/campaigns")
  return { ok: true }
}

/** Sends a short test email from a verified sender to the signed-in person, so they can see that email really leaves and lands. */
export async function sendSenderTestEmail(senderId: string): Promise<ActionResult> {
  const { organization, membership, user } = await requireOrg()
  assertManager(membership.role)
  const sender = await prisma.campaignSender.findFirst({ where: { id: senderId, organizationId: organization.id } })
  if (!sender) return { ok: false, message: "Sender not found" }
  if (!sender.verifiedAt) return { ok: false, message: "Verify this sender first" }
  if (!emailSendingConfigured()) return { ok: false, message: "Email sending is not switched on for your workspace yet. Ask LeadHub support to enable it." }
  const limited = await rateLimit(`sender-test:${organization.id}`, 10, 60 * 60_000)
  if (!limited.allowed) return { ok: false, message: "Test email limit reached. Try again later" }
  const result = await sendMail({
    to: user.email,
    from: `${sender.name} <${sender.email}>`,
    subject: "LeadHub test email",
    text: `This is a test from LeadHub. If you can read it, emails from ${sender.email} are leaving and reaching you.`,
    html: `<p>This is a test from LeadHub.</p><p>If you can read it, emails from <strong>${escapeHtml(sender.email)}</strong> are leaving and reaching you.</p>`,
  })
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}

export async function selectCampaignSender(campaignId: string, senderId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  const [campaign, sender] = await Promise.all([
    requireDraft(campaignId, organization.id),
    prisma.campaignSender.findFirst({ where: { id: senderId, organizationId: organization.id, verifiedAt: { not: null } } }),
  ])
  if (!campaign) return { ok: false, message: "Editable campaign not found" }
  if (!sender) return { ok: false, message: "Verify the sender before selecting it" }
  await prisma.campaignEmail.update({ where: { campaignId }, data: { senderId: sender.id, senderName: sender.name, senderEmail: sender.email } })
  revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true }
}

export async function previewCampaignAudience(campaignId: string, input: AudienceSelection) {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  if (!await requireDraft(campaignId, organization.id)) return { ok: false as const, message: "Editable campaign not found" }
  const preview = await previewAudience(organization, input, 25, { allowPendingConsent: true })
  if (!preview.ok) return preview
  const { result } = preview
  return { ok: true as const, data: { ...result, recipients: result.recipients.map((row) => ({ ...row, receivedAt: row.receivedAt.toISOString() })) } }
}

export async function saveCampaignAudience(campaignId: string, input: AudienceSelection): Promise<ActionResult> {
  const result = await previewCampaignAudience(campaignId, input)
  if (!result.ok) return { ok: false, message: result.message }
  const { organization } = await requireOrg()
  await prisma.campaignEmail.update({ where: { campaignId, campaign: { organizationId: organization.id } }, data: { audience: input } })
  revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true }
}

export async function searchAudienceLeads(campaignId: string, query: string) {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  if (!await requireDraft(campaignId, organization.id)) return []
  return searchOrgLeads(organization.id, query)
}

export async function getCampaignAudienceLeads(campaignId: string, leadIds: string[]) {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  if (!await requireDraft(campaignId, organization.id)) return []
  return getOrgLeads(organization.id, leadIds)
}

export async function saveCampaignSubject(campaignId: string, input: { subject: string; previewText: string }): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  if (!await requireDraft(campaignId, organization.id)) return { ok: false, message: "Editable campaign not found" }
  const parsed = z.object({ subject: z.string().trim().min(1).max(200).refine((value) => !/[\r\n]/.test(value)), previewText: z.string().trim().max(250) }).safeParse(input)
  if (!parsed.success) return { ok: false, message: "Enter a subject of 200 characters or fewer" }
  await prisma.campaignEmail.update({ where: { campaignId }, data: parsed.data })
  revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true }
}

export async function saveCampaignDesign(campaignId: string, input: EmailDesign): Promise<ActionResult<{ html: string }>> {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  if (!await requireDraft(campaignId, organization.id)) return { ok: false, message: "Editable campaign not found" }
  const parsed = designSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the email design" }
  const design = parsed.data
  const compiled = compileEmailDesign(design)
  if (!compiled.ok) return { ok: false, message: compiled.message }
  const { html, text } = compiled
  await prisma.campaignEmail.update({ where: { campaignId }, data: { editorType: design.mode, design, html, text } })
  revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true, data: { html } }
}

export async function saveCampaignSettings(campaignId: string, input: CampaignSettings): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  if (!await requireDraft(campaignId, organization.id)) return { ok: false, message: "Editable campaign not found" }
  const parsed = campaignSettingsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the additional settings" }
  if (parsed.data.expiresAt && new Date(parsed.data.expiresAt) <= new Date()) {
    return { ok: false, message: "Expiration must be in the future" }
  }
  await prisma.campaignEmail.update({ where: { campaignId }, data: {
    settings: parsed.data, replyToEmail: parsed.data.replyToEmail || null,
  } })
  revalidatePath(`/dashboard/campaigns/${campaignId}`)
  return { ok: true }
}

export async function sendCampaignTestEmail(campaignId: string, to: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  assertManager(membership.role)
  const parsed = z.string().trim().email().max(254).safeParse(to)
  if (!parsed.success) return { ok: false, message: "Enter a valid test email address" }
  const email = await prisma.campaignEmail.findFirst({
    where: { campaignId, campaign: { organizationId: organization.id, channel: "EMAIL", status: "DRAFT" } },
    include: { sender: true },
  })
  if (!email) return { ok: false, message: "Editable email campaign not found" }
  if (!email.sender?.verifiedAt || !email.senderEmail) return { ok: false, message: "Choose a verified sender first" }
  if (!email.subject?.trim() || !email.html?.trim()) return { ok: false, message: "Save a subject and design first" }
  const limited = await rateLimit(`campaign-test:${organization.id}`, 10, 60 * 60_000)
  if (!limited.allowed) return { ok: false, message: "Test email limit reached. Try again later" }
  const result = await sendMail({
    to: parsed.data,
    from: `${email.senderName ?? email.sender.name} <${email.senderEmail}>`,
    replyTo: email.replyToEmail ?? undefined,
    subject: `[Test] ${email.subject}`,
    html: email.html,
    text: email.text ?? "",
  })
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}
