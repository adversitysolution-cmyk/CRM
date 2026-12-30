"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { isE164 } from "@/lib/whatsapp/phone"
import type { Prisma } from "@prisma/client"
import { alertWhatsAppSchema, blanksLeft } from "@/lib/stock-alert-whatsapp"
import type { TemplateContent } from "@/lib/whatsapp/templates"
import { entitlementsOf } from "@/lib/plan-service"
import { rateLimit } from "@/lib/rate-limit"
import { refreshReadiness } from "@/lib/whatsapp/readiness-service"
import { connectNumber, updateCredentials, type ConnectedNumber } from "@/lib/whatsapp/connect-service"
import type { ActionResult } from "@/actions/auth"
import { assignNumber, campaignBlockingRemoval, numberFor, swapWithSpare } from "@/lib/whatsapp/routing-service"

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can change WhatsApp settings" }

function refresh() {
  revalidatePath("/dashboard/whatsapp")
  revalidatePath("/dashboard/whatsapp/settings")
}

/**
 * Adds a number the owner already registered with Meta, from its account id, phone number id and token (and the app secret when it sits under
 * their own Meta app). Everything is checked with Meta first. The token is never returned.
 */
export async function connectWhatsAppNumber(input: { wabaId: string; phoneNumberId: string; token: string; appSecret?: string }): Promise<ActionResult<{ account: ConnectedNumber; warnings: string[]; reconnected: boolean }> & { field?: string }> {
  const context = await requireManager()
  if (!context) return DENIED
  if (!(await rateLimit(`wa-connect:${context.organization.id}`, 8, 10 * 60_000)).allowed) return { ok: false, message: "Too many attempts. Wait a few minutes and try again." }
  const result = await connectNumber({ organizationId: context.organization.id, entitlements: entitlementsOf(context.organization), fields: { ...input, appSecret: input.appSecret ?? null } })
  if (!result.ok) return { ok: false, message: result.message, field: result.field }
  refresh()
  revalidatePath("/dashboard")
  return { ok: true, data: { account: result.account, warnings: result.warnings, reconnected: result.reconnected } }
}

/** Gives a number a new token (and, if the app secret changed, the new secret), after checking it works for that number. */
export async function updateWhatsAppToken(accountId: string, input: { token: string; appSecret?: string }): Promise<ActionResult<{ warnings: string[] }>> {
  const context = await requireManager()
  if (!context) return DENIED
  if (!(await rateLimit(`wa-connect:${context.organization.id}`, 8, 10 * 60_000)).allowed) return { ok: false, message: "Too many attempts. Wait a few minutes and try again." }
  const result = await updateCredentials({ organizationId: context.organization.id, accountId, fields: { ...input, appSecret: input.appSecret ?? null } })
  if (!result.ok) return { ok: false, message: result.message }
  refresh()
  return { ok: true, data: { warnings: result.warnings } }
}

/** Pausing stops every send from this company's number straight away; replies and history are kept. */
export async function setWhatsAppPaused(accountId: string, paused: boolean): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.whatsAppAccount.updateMany({ where: { id: accountId, organizationId: context.organization.id, status: { in: paused ? ["CONNECTED"] : ["PAUSED"] } }, data: { status: paused ? "PAUSED" : "CONNECTED" } })
  if (done.count === 0) return { ok: false, message: "Could not change that number" }
  refresh()
  return { ok: true }
}

/** Disconnecting keeps the conversation history but stops all sending and removes the stored connection. */
export async function disconnectWhatsApp(accountId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  // A campaign still to be sent from this number would stall silently, so it has to be paused or cancelled first.
  const busy = await campaignBlockingRemoval(context.organization.id, accountId)
  if (busy) return { ok: false, message: `The campaign “${busy}” is still to be sent from this number. Cancel it, or let it finish, first.` }
  const done = await prisma.whatsAppAccount.updateMany({ where: { id: accountId, organizationId: context.organization.id }, data: { status: "DISCONNECTED", tokenEncrypted: null } })
  if (done.count === 0) return { ok: false, message: "Number not found" }
  refresh()
  return { ok: true }
}

export async function setContactBlocked(phone: string, blocked: boolean): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  if (!isE164(phone)) return { ok: false, message: "That does not look like a phone number" }
  await prisma.whatsAppContact.upsert({
    where: { organizationId_phone: { organizationId: context.organization.id, phone } },
    create: { organizationId: context.organization.id, phone, blockedAt: blocked ? new Date() : null },
    update: { blockedAt: blocked ? new Date() : null },
  })
  refresh()
  return { ok: true }
}

/** Asks Meta how the number stands (registration, display name, account review, business verification, quality, daily limit) and saves it. */
export async function refreshWhatsAppAccount(accountId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const account = await prisma.whatsAppAccount.findFirst({ where: { id: accountId, organizationId: context.organization.id }, select: { id: true } })
  if (!account) return { ok: false, message: "Number not found" }
  const result = await refreshReadiness(account.id)
  refresh()
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}

/**
 * Which approved template tells people their product is back, and which tells them its price dropped, and what goes in the blanks.
 * Checked on the server against this company's own approved templates: the browser could send any id.
 */
export async function saveStockAlertWhatsApp(input: unknown): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can change this" }
  const parsed = alertWhatsAppSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the choices and try again" }
  const account = await numberFor(organization.id, "SUPPORT")
  for (const [key, setup] of Object.entries(parsed.data) as ["restock" | "priceDrop", { templateId: string; values?: Record<string, string> }][]) {
    if (!account) return { ok: false, message: "Connect a WhatsApp number first" }
    const template = await prisma.whatsAppTemplate.findFirst({ where: { id: setup.templateId, organizationId: organization.id, account: { wabaId: account.wabaId }, status: "APPROVED" } })
    if (!template) return { ok: false, message: "That template is not approved, or was removed" }
    const content = template.content as unknown as TemplateContent
    if (content.unsupported) return { ok: false, message: `LeadHub cannot send that kind of template yet: ${content.unsupported}` }
    const missing = blanksLeft(content.variables ?? [], setup)
    if (missing.length) return { ok: false, message: `Fill in: ${missing.map((blank) => blank.label).join(", ")} (${key === "restock" ? "back in stock" : "price dropped"})` }
  }
  await prisma.organization.update({ where: { id: organization.id }, data: { stockAlertWhatsApp: parsed.data as Prisma.InputJsonValue } })
  revalidatePath("/dashboard/whatsapp/settings")
  return { ok: true }
}

const roleSchema = z.object({ role: z.enum(["CAMPAIGNS", "SUPPORT", "BOTH", "BACKUP"]), pointToSupport: z.boolean() })

/** What this number is for: campaigns, the team's one-to-one chats, both, or a spare. Only changes where future messages are sent from. */
export async function setWhatsAppRole(accountId: string, input: unknown): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = roleSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Choose what this number is for" }
  const account = await prisma.whatsAppAccount.findFirst({ where: { id: accountId, organizationId: context.organization.id }, select: { id: true } })
  if (!account) return { ok: false, message: "Number not found" }
  const held = await prisma.whatsAppAccount.findFirst({ where: { id: account.id }, select: { assignedToId: true } })
  if (held?.assignedToId && (parsed.data.role === "CAMPAIGNS" || parsed.data.role === "BACKUP")) return { ok: false, message: "This number belongs to a team member. Take it from them first if you want to use it for campaigns or as the spare." }
  // The link to the support number only makes sense on a number that does not chat itself.
  await prisma.whatsAppAccount.update({ where: { id: account.id }, data: { role: parsed.data.role, pointToSupport: parsed.data.role === "CAMPAIGNS" && parsed.data.pointToSupport } })
  refresh()
  return { ok: true }
}

/** The number has a problem, so a spare takes over its job (see swapWithSpare). */
export async function swapWithBackup(accountId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const result = await swapWithSpare(context.organization.id, accountId)
  if (!result.ok) return result
  refresh()
  return { ok: true }
}

const teamNumberSchema = z.object({ userId: z.string().min(1), accountId: z.string().min(1).nullable(), callNumber: z.string().trim().max(20).nullable() })

/** Gives a team member their WhatsApp number and the SIM they call from. Owners and admins only. */
export async function saveTeamNumber(input: unknown): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = teamNumberSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the choices and try again" }
  const call = parsed.data.callNumber ? parsed.data.callNumber.replace(/[\s-]/g, "") : null
  if (call && !isE164(call)) return { ok: false, message: "Enter the SIM number with its country code, like +919876543210." }
  const result = await assignNumber(context.organization.id, parsed.data.userId, { accountId: parsed.data.accountId, callNumber: call })
  if (!result.ok) return result
  refresh()
  return { ok: true }
}

/** Whether a team member must have reached a lead by phone before starting a WhatsApp chat with them. Replies to someone who wrote first are never held back. */
export async function setCallBeforeWhatsApp(on: boolean): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  await prisma.organization.update({ where: { id: context.organization.id }, data: { callBeforeWhatsApp: on === true } })
  refresh()
  return { ok: true }
}
