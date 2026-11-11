import "server-only"
import type { Prisma, PrismaClient } from "@prisma/client"
import { prisma } from "@/lib/db"
import { notify } from "@/lib/notifications"
import { logLeadEvent } from "@/lib/lead-events"
import { takeNext, type Candidate } from "@/lib/lead-assignment-rules"

type Client = PrismaClient | Prisma.TransactionClient

const OPEN_LEAD: Prisma.LeadWhereInput = {
  // Inactive leads are not work, so they do not count against anyone when new leads are shared out.
  dormantAt: null,
  OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } }],
}

/**
 * The people who may receive a pipeline's new leads, with how many open leads each already has.
 * If the owner has picked people for this pipeline, only they are asked. Otherwise it is every telecaller who is active and taking leads.
 */
export async function loadCandidates(client: Client, organizationId: string, pipelineId: string | null): Promise<Candidate[]> {
  const chosen = pipelineId ? await client.pipelineAssignee.findMany({ where: { pipelineId }, select: { userId: true } }) : []
  const memberships = await client.membership.findMany({
    where: {
      organizationId,
      availableForLeads: true,
      user: { active: true },
      ...(chosen.length ? { userId: { in: chosen.map((row) => row.userId) }, role: { in: ["TELECALLER", "MEMBER"] } } : { role: "TELECALLER" }),
    },
    select: { userId: true, user: { select: { name: true } } },
  })
  if (!memberships.length) return []
  const counts = await client.lead.groupBy({
    by: ["assignedToId"],
    where: { organizationId, assignedToId: { in: memberships.map((row) => row.userId) }, ...OPEN_LEAD },
    _count: { _all: true },
    _max: { assignedAt: true },
  })
  const byUser = new Map(counts.map((row) => [row.assignedToId, row]))
  return memberships.map((row) => ({
    userId: row.userId,
    name: row.user.name,
    openLeads: byUser.get(row.userId)?._count._all ?? 0,
    lastAssignedAt: byUser.get(row.userId)?._max.assignedAt?.getTime() ?? 0,
  }))
}

export async function chooseAssignee(client: Client, input: { organizationId: string; pipelineId: string | null; exclude?: string[] }) {
  const candidates = await loadCandidates(client, input.organizationId, input.pipelineId)
  return takeNext(candidates, input.exclude ?? [])
}

export type AssignOutcome = { assigned: number; nobodyAvailable: number }

/**
 * Gives every listed lead that has no owner an owner, sharing them fairly. Safe to run twice: a lead that already has an
 * owner is left alone. The new owner is told, except when the lead came from WhatsApp, where the "new message" note already did.
 */
export async function assignUnowned(organizationId: string, leadIds: string[]): Promise<AssignOutcome> {
  const outcome: AssignOutcome = { assigned: 0, nobodyAvailable: 0 }
  if (!leadIds.length) return outcome
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { autoAssignLeads: true } })
  if (!org?.autoAssignLeads) return outcome
  const leads = await prisma.lead.findMany({ where: { id: { in: leadIds }, organizationId, assignedToId: null }, select: { id: true, name: true, pipelineId: true, sourceType: true, sourceName: true }, orderBy: { receivedAt: "asc" } })
  const pools = new Map<string, Candidate[]>()
  for (const lead of leads) {
    const key = lead.pipelineId ?? "none"
    if (!pools.has(key)) pools.set(key, await loadCandidates(prisma, organizationId, lead.pipelineId))
    const chosen = takeNext(pools.get(key)!)
    if (!chosen) {
      outcome.nobodyAvailable++
      continue
    }
    const claimed = await prisma.lead.updateMany({ where: { id: lead.id, assignedToId: null }, data: { assignedToId: chosen.userId, assignedAt: new Date() } })
    if (claimed.count === 0) continue
    outcome.assigned++
    await logLeadEvent({ organizationId, leadId: lead.id, type: "ASSIGNED", ownerId: chosen.userId, summary: `Assigned to ${chosen.name} automatically (fewest open leads)` })
    if (lead.sourceType !== "WHATSAPP") {
      await notify({
        recipientId: chosen.userId,
        organizationId,
        type: "LEAD_ASSIGNED",
        priority: "IMPORTANT",
        title: "New lead for you",
        body: `${lead.name ?? "A new lead"} came in from ${lead.sourceName}.`,
        href: `/dashboard/calls/${lead.id}`,
        dedupeKey: `auto-assign:${lead.id}:${chosen.userId}`,
      })
    }
  }
  return outcome
}

/** Hands one lead to someone else, because its owner did not answer in time or can no longer take it. Returns the new owner, or null if there is nobody to give it to. */
export async function handOver(input: { organizationId: string; leadId: string; fromUserId: string | null; reason: string }) {
  const lead = await prisma.lead.findFirst({ where: { id: input.leadId, organizationId: input.organizationId }, select: { id: true, name: true, pipelineId: true, assignedToId: true } })
  if (!lead) return null
  const next = await chooseAssignee(prisma, { organizationId: input.organizationId, pipelineId: lead.pipelineId, exclude: [input.fromUserId, lead.assignedToId].filter((id): id is string => !!id) })
  if (!next) return null
  const moved = await prisma.lead.updateMany({ where: { id: lead.id, assignedToId: lead.assignedToId }, data: { assignedToId: next.userId, assignedAt: new Date(), needsFollowUpAt: null } })
  if (moved.count === 0) return null
  const fromName = lead.assignedToId ? (await prisma.user.findUnique({ where: { id: lead.assignedToId }, select: { name: true } }))?.name : null
  await logLeadEvent({ organizationId: input.organizationId, leadId: lead.id, type: "REASSIGNED", ownerId: next.userId, summary: `${fromName ? `Moved from ${fromName} to ${next.name}` : `Assigned to ${next.name}`}: ${input.reason}` })
  await notify({
    recipientId: next.userId,
    organizationId: input.organizationId,
    type: "LEAD_ASSIGNED",
    priority: "CRITICAL",
    title: "A customer is waiting for you",
    body: `${lead.name ?? "A lead"} was handed to you: ${input.reason}.`,
    href: `/dashboard/calls/${lead.id}`,
    dedupeKey: `handover:${lead.id}:${next.userId}:${Math.floor(Date.now() / 60_000)}`,
  })
  if (lead.assignedToId && lead.assignedToId !== next.userId) {
    await notify({
      recipientId: lead.assignedToId,
      organizationId: input.organizationId,
      type: "LEAD_HANDOFF",
      title: "A lead was moved to someone else",
      body: `${lead.name ?? "A lead"} went to ${next.name}: ${input.reason}.`,
      href: `/dashboard/calls/${lead.id}`,
      dedupeKey: `handover-from:${lead.id}:${lead.assignedToId}:${Math.floor(Date.now() / 60_000)}`,
    })
  }
  return next
}
