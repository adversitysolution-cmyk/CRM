"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { requireSuperAdmin } from "@/lib/admin-auth"
import { linkTestNumber } from "@/lib/whatsapp/account"
import { getPhoneNumber } from "@/lib/whatsapp/client"
import { sendWhatsAppTemplate, sendWhatsAppText } from "@/lib/whatsapp/service"
import { isE164 } from "@/lib/whatsapp/phone"
import type { ActionResult } from "@/actions/auth"

/** Platform tools for trying WhatsApp with Meta's test number. Super admin only. */

export async function adminLinkTestNumber(organizationId: string): Promise<ActionResult> {
  await requireSuperAdmin()
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true } })
  if (!org) return { ok: false, message: "Workspace not found" }
  const account = await linkTestNumber(org.id)
  if (!account) return { ok: false, message: "WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_BUSINESS_ACCOUNT_ID are not set on the server" }
  revalidatePath("/admin/whatsapp")
  return { ok: true }
}

export async function adminUnlinkTestNumber(): Promise<ActionResult> {
  await requireSuperAdmin()
  if (!env.WHATSAPP_PHONE_NUMBER_ID) return { ok: false, message: "No test number is configured" }
  await prisma.whatsAppAccount.deleteMany({ where: { phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID, isTest: true } })
  revalidatePath("/admin/whatsapp")
  return { ok: true }
}

export type ConnectionCheck = { displayPhone: string | null; verifiedName: string | null; quality: string | null; tier: string | null }

/** Asks Meta, using the server's token, about the test number. Proves the token and number work. */
export async function adminCheckConnection(): Promise<ActionResult<ConnectionCheck>> {
  await requireSuperAdmin()
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) return { ok: false, message: "WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing on the server" }
  const result = await getPhoneNumber(env.WHATSAPP_ACCESS_TOKEN, env.WHATSAPP_PHONE_NUMBER_ID)
  if (!result.ok) return { ok: false, message: result.info.message }
  return { ok: true, data: { displayPhone: result.data.display_phone_number ?? null, verifiedName: result.data.verified_name ?? null, quality: result.data.quality_rating ?? null, tier: result.data.messaging_limit_tier ?? null } }
}

async function linkedOrganizationId(): Promise<string | null> {
  if (!env.WHATSAPP_PHONE_NUMBER_ID) return null
  const account = await prisma.whatsAppAccount.findUnique({ where: { phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID }, select: { organizationId: true } })
  return account?.organizationId ?? null
}

export async function adminSendTestTemplate(to: string): Promise<ActionResult<{ waMessageId: string | null }>> {
  const admin = await requireSuperAdmin()
  const phone = to.trim()
  if (!isE164(phone)) return { ok: false, message: "Enter the number with its country code, like +919876543210" }
  const organizationId = await linkedOrganizationId()
  if (!organizationId) return { ok: false, message: "Link the test number to a workspace first" }
  const result = await sendWhatsAppTemplate({ organizationId, to: phone, name: "hello_world", language: "en_US", sentById: admin.id, preview: "Hello World (Meta sample template)" })
  revalidatePath("/admin/whatsapp")
  if (!result.ok) return { ok: false, message: result.message }
  return { ok: true, data: { waMessageId: result.message.waMessageId } }
}

export async function adminSendTestText(to: string, text: string): Promise<ActionResult<{ waMessageId: string | null }>> {
  const admin = await requireSuperAdmin()
  const phone = to.trim()
  if (!isE164(phone)) return { ok: false, message: "Enter the number with its country code, like +919876543210" }
  const organizationId = await linkedOrganizationId()
  if (!organizationId) return { ok: false, message: "Link the test number to a workspace first" }
  const result = await sendWhatsAppText({ organizationId, to: phone, text, sentById: admin.id })
  revalidatePath("/admin/whatsapp")
  if (!result.ok) return { ok: false, message: result.message }
  return { ok: true, data: { waMessageId: result.message.waMessageId } }
}

/** Meta's price per delivered message, used only for the cost estimate shown before a campaign. Super admin only. */
export async function adminSaveRate(category: "MARKETING" | "UTILITY" | "AUTHENTICATION", price: string): Promise<ActionResult> {
  await requireSuperAdmin()
  const value = Number(price)
  if (!Number.isFinite(value) || value < 0 || value > 1000) return { ok: false, message: "Enter a price in rupees, like 0.8631" }
  await prisma.whatsAppRate.upsert({ where: { country_category: { country: "IN", category } }, create: { country: "IN", category, price: value, currency: "INR" }, update: { price: value } })
  revalidatePath("/admin/whatsapp")
  return { ok: true }
}
