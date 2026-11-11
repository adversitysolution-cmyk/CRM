import "server-only"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { loadCandidates } from "@/lib/lead-assignment"
import { takeNext, type Candidate } from "@/lib/lead-assignment-rules"
import { restartReplyClock } from "@/lib/lead-reply"
import { notify } from "@/lib/notifications"

const WORKERS = ["TELECALLER", "MEMBER"] as const

/** Not won, not lost. A leaver's closed leads stay in their name so past sales are still credited to them. */
const OPEN: Prisma.LeadWhereInput = { OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } }] }

export type HandoverPreview = { name: string; openLeads: number; closedLeads: number; number: { id: string; display: string } | null; sim: string | null; active: boolean }

/** What leaving would move: the open leads, the WhatsApp number and the SIM. */
export async function previewHandover(organizationId: string, userId: string): Promise<HandoverPreview | null> {
  const member = await prisma.membership.findFirst({ where: { organizationId, userId, role: { in: [...WORKERS] } }, select: { callNumber: true, user: { select: { name: true, active: true } } } })
  if (!member) return null
  const [open, total, account] = await Promise.all([
    prisma.lead.count({ where: { organizationId, assignedToId: userId, ...OPEN } }),
    prisma.lead.count({ where: { organizationId, assignedToId: userId } }),
    prisma.whatsAppAccount.findFirst({ where: { organizationId, assignedToId: userId }, select: { id: true, displayPhone: true } }),
  ])
  return { name: member.user.name ?? "This person", openLeads: open, closedLeads: total - open, number: account ? { id: account.id, display: account.displayPhone } : null, sim: member.callNumber, active: member.user.active }
}

export type HandoverInput = {
  organizationId: string
  fromUserId: string
  actorId: string
  /** Where the open leads go: one person, shared out evenly among whoever is taking leads, or left without an owner. */
  leads: { mode: "PERSON"; toUserId: string } | { mode: "SPREAD" } | { mode: "POOL" }
  /** Who receives the WhatsApp number. Null leaves it with nobody, so it becomes a shared number again. */
  numberToUserId: string | null
  /** Switch the person off so they can no longer sign in. */
  deactivate: boolean
}
export type HandoverResult = { ok: true; moved: number; perPerson: { userId: string; name: string; count: number }[]; numberMoved: boolean } | { ok: false; message: string }

/**
 * Everything that has to happen when a team member leaves, in one go: their open leads get new owners and the reply clock starts again for
 * them, their WhatsApp number is freed or passed on, and the person is switched off. Closed leads stay with them for the reports.
 */
export async function handOverMember(input: HandoverInput): Promise<HandoverResult> {
  const { organizationId, fromUserId } = input
  const from = await prisma.membership.findFirst({ where: { organizationId, userId: fromUserId, role: { in: [...WORKERS] } }, select: { id: true, user: { select: { name: true } } } })
  if (!from) return { ok: false, message: "Team member not found" }
  const fromName = from.user.name ?? "A team member"
  let target: { userId: string; name: string } | null = null
  if (input.leads.mode === "PERSON") {
    if (input.leads.toUserId === fromUserId) return { ok: false, message: "Choose someone else to take the leads" }
    const to = await prisma.membership.findFirst({ where: { organizationId, userId: input.leads.toUserId, role: { in: [...WORKERS] }, user: { active: true } }, select: { user: { select: { name: true } } } })
    if (!to) return { ok: false, message: "The person to receive the leads was not found, or is switched off" }
    target = { userId: input.leads.toUserId, name: to.user.name ?? "a team member" }
  }
  if (input.numberToUserId) {
    if (input.numberToUserId === fromUserId) return { ok: false, message: "Choose someone else to take the number" }
    const to = await prisma.membership.findFirst({ where: { organizationId, userId: input.numberToUserId, role: { in: [...WORKERS] }, user: { active: true } }, select: { id: true } })
    if (!to) return { ok: false, message: "The person to receive the number was not found, or is switched off" }
  }

  const leads = await prisma.lead.findMany({ where: { organizationId, assignedToId: fromUserId, ...OPEN }, select: { id: true, pipelineId: true }, orderBy: { receivedAt: "asc" } })

  // Decide each lead's new owner first, so the whole change is written together.
  const newOwner = new Map<string, { userId: string; name: string } | null>()
  if (input.leads.mode === "PERSON") for (const lead of leads) newOwner.set(lead.id, target)
  else if (input.leads.mode === "POOL") for (const lead of leads) newOwner.set(lead.id, null)
  else {
    const pools = new Map<string, Candidate[]>()
    for (const lead of leads) {
      const key = lead.pipelineId ?? "none"
      if (!pools.has(key)) pools.set(key, await loadCandidates(prisma, organizationId, lead.pipelineId))
      const chosen = takeNext(pools.get(key)!, [fromUserId])
      newOwner.set(lead.id, chosen ? { userId: chosen.userId, name: chosen.name ?? "a team member" } : null)
    }
  }

  const now = new Date()
  const byOwner = new Map<string | null, string[]>()
  for (const lead of leads) {
    const owner = newOwner.get(lead.id)?.userId ?? null
    byOwner.set(owner, [...(byOwner.get(owner) ?? []), lead.id])
  }
  await prisma.$transaction(async (tx) => {
    for (const [owner, ids] of byOwner) await tx.lead.updateMany({ where: { id: { in: ids }, assignedToId: fromUserId }, data: { assignedToId: owner, assignedAt: owner ? now : null, needsFollowUpAt: null } })
    await tx.leadEvent.createMany({
      data: leads.map((lead) => {
        const owner = newOwner.get(lead.id)
        return { organizationId, leadId: lead.id, type: owner ? "REASSIGNED" : "UNOWNED", actorId: input.actorId, ownerId: owner?.userId ?? null, summary: owner ? `Moved from ${fromName} to ${owner.name}: ${fromName} has left` : `${fromName} has left, so this lead is waiting for a new owner` }
      }),
    })
    // The number is freed first: a number can belong to only one person.
    const account = await tx.whatsAppAccount.findFirst({ where: { organizationId, assignedToId: fromUserId }, select: { id: true } })
    if (account) {
      await tx.whatsAppAccount.update({ where: { id: account.id }, data: { assignedToId: null } })
      if (input.numberToUserId) {
        await tx.whatsAppAccount.updateMany({ where: { organizationId, assignedToId: input.numberToUserId }, data: { assignedToId: null } })
        await tx.whatsAppAccount.update({ where: { id: account.id }, data: { assignedToId: input.numberToUserId, role: "SUPPORT" } })
      }
    }
    await tx.membership.update({ where: { id: from.id }, data: { callNumber: null, availableForLeads: false } })
    if (input.deactivate) {
      await tx.user.update({ where: { id: fromUserId }, data: { active: false } })
      await tx.session.deleteMany({ where: { userId: fromUserId } })
    }
  }, { timeout: 60_000 })

  const moved = [...byOwner.entries()].filter(([owner]) => owner).flatMap(([, ids]) => ids)
  if (moved.length) await restartReplyClock(organizationId, moved).catch((error) => console.error("handover_reply_clock_failed", error))
  const perPerson = [...byOwner.entries()].flatMap(([owner, ids]) => {
    if (!owner) return []
    const name = [...newOwner.values()].find((value) => value?.userId === owner)?.name ?? "a team member"
    return [{ userId: owner, name, count: ids.length }]
  })
  for (const person of perPerson) {
    await notify({ recipientId: person.userId, organizationId, type: "LEAD_ASSIGNED", priority: "IMPORTANT", title: `${person.count} lead${person.count === 1 ? "" : "s"} handed to you`, body: `${fromName} has left, and their open leads are now yours. Each one is waiting for a first reply.`, href: "/dashboard/calls", dedupeKey: `handover-member:${fromUserId}:${person.userId}:${Math.floor(Date.now() / 60_000)}` }).catch(() => undefined)
  }
  return { ok: true, moved: leads.length, perPerson, numberMoved: Boolean(input.numberToUserId) }
}
