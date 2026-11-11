import "server-only"
import type { WhatsAppAccount } from "@prisma/client"
import { prisma } from "@/lib/db"
import { chooseNumber, type Purpose } from "@/lib/whatsapp/routing"

const WINDOW_MS = 24 * 3_600_000

/** The number that should send this kind of message to this person, or null when none can. */
export async function numberFor(organizationId: string, purpose: Purpose, options: { phone?: string | null; userId?: string | null } = {}): Promise<WhatsAppAccount | null> {
  const accounts = await prisma.whatsAppAccount.findMany({ where: { organizationId }, orderBy: { connectedAt: "asc" } })
  if (accounts.length === 0) return null
  let lastWroteTo: string | null = null
  if (purpose === "SUPPORT" && options.phone && accounts.length > 1) {
    const last = await prisma.whatsAppMessage.findFirst({ where: { organizationId, contactPhone: options.phone, direction: "INBOUND", createdAt: { gte: new Date(Date.now() - WINDOW_MS) } }, orderBy: { createdAt: "desc" }, select: { accountId: true } })
    lastWroteTo = last?.accountId ?? null
  }
  const choice = chooseNumber(accounts, purpose, lastWroteTo, options.userId)
  return choice ? (accounts.find((account) => account.id === choice.number.id) ?? null) : null
}

/** Templates belong to the Meta business account, so every number under it can send them. */
export const sameWaba = (account: { wabaId: string }) => ({ account: { wabaId: account.wabaId } })

/**
 * The number has a problem, so a spare takes over its job. The spare gets this number's role, and this number becomes the spare, ready to
 * switch back once it is fixed. Only changes where future messages go from.
 */
export async function swapWithSpare(organizationId: string, accountId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const current = await prisma.whatsAppAccount.findFirst({ where: { id: accountId, organizationId } })
  if (!current) return { ok: false, message: "Number not found" }
  if (current.role === "BACKUP") return { ok: false, message: "This number is already the spare" }
  const spare = await prisma.whatsAppAccount.findFirst({ where: { organizationId, role: "BACKUP", status: "CONNECTED", OR: [{ checkOk: null }, { checkOk: true }] }, orderBy: { connectedAt: "asc" } })
  if (!spare) return { ok: false, message: "There is no working spare number. Add one and set it to Backup first." }
  await prisma.$transaction([
    // The old number lets go first: a person can have only one number.
    prisma.whatsAppAccount.update({ where: { id: current.id }, data: { role: "BACKUP", pointToSupport: false, assignedToId: null } }),
    prisma.whatsAppAccount.update({ where: { id: spare.id }, data: { role: current.role, pointToSupport: current.pointToSupport, assignedToId: current.assignedToId } }),
  ])
  return { ok: true }
}

/** The name of a campaign still to be sent from this number, which stops it being removed. Null when nothing depends on it. */
export async function campaignBlockingRemoval(organizationId: string, accountId: string): Promise<string | null> {
  const busy = await prisma.whatsAppCampaign.findFirst({ where: { accountId, organizationId, status: { in: ["SENDING", "SCHEDULED", "PAUSED"] } }, select: { name: true } })
  return busy?.name ?? null
}

const WORKER_ROLES = ["TELECALLER", "MEMBER"] as const

/**
 * Gives a team member their own WhatsApp number (or takes it away with null), and records the SIM they call from. A number belongs to one person;
 * one already given to somebody else is refused rather than quietly moved. A number given to a person becomes a Support number, because it
 * would otherwise be used for campaigns.
 */
export async function assignNumber(organizationId: string, userId: string, input: { accountId: string | null; callNumber?: string | null }): Promise<{ ok: true } | { ok: false; message: string }> {
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId, role: { in: [...WORKER_ROLES] }, user: { active: true } }, select: { id: true, user: { select: { name: true } } } })
  if (!membership) return { ok: false, message: "Only active telecallers and team members can be given a number" }
  if (input.accountId) {
    const account = await prisma.whatsAppAccount.findFirst({ where: { id: input.accountId, organizationId }, include: { assignedTo: { select: { name: true } } } })
    if (!account) return { ok: false, message: "Number not found" }
    if (account.assignedToId && account.assignedToId !== userId) return { ok: false, message: `This number already belongs to ${account.assignedTo?.name ?? "someone else"}. Take it from them first.` }
    if (account.status === "DISCONNECTED") return { ok: false, message: "This number is disconnected" }
  }
  const call = input.callNumber === undefined ? undefined : input.callNumber
  await prisma.$transaction([
    prisma.whatsAppAccount.updateMany({ where: { organizationId, assignedToId: userId, ...(input.accountId ? { id: { not: input.accountId } } : {}) }, data: { assignedToId: null } }),
    ...(input.accountId ? [prisma.whatsAppAccount.update({ where: { id: input.accountId }, data: { assignedToId: userId, role: "SUPPORT", pointToSupport: false } })] : []),
    ...(call !== undefined ? [prisma.membership.update({ where: { id: membership.id }, data: { callNumber: call } })] : []),
  ])
  return { ok: true }
}

/**
 * Someone wrote to a number that belongs to a team member. If the lead has no owner yet, that member becomes the owner, so the person whose
 * number the customer used is the one who answers. Returns whether the lead was given to them.
 */
export async function claimForNumberOwner(organizationId: string, accountId: string, leadId: string): Promise<string | null> {
  const account = await prisma.whatsAppAccount.findFirst({ where: { id: accountId, organizationId, assignedTo: { active: true } }, select: { assignedToId: true } })
  if (!account?.assignedToId) return null
  const claimed = await prisma.lead.updateMany({ where: { id: leadId, organizationId, assignedToId: null }, data: { assignedToId: account.assignedToId, assignedAt: new Date() } })
  return claimed.count > 0 ? account.assignedToId : null
}
