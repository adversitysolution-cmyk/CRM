import "server-only"
import { prisma } from "@/lib/db"
import { notify } from "@/lib/notifications"
import { assignUnowned } from "@/lib/lead-assignment"
import { logLeadEvent } from "@/lib/lead-events"
import { wakeLead } from "@/lib/dormant"
import { isEngagementClick } from "@/lib/journeys/engagement"
import { INTEREST_LABEL, interestReason, isInterestLevel, raisedInterest, replacesReason, summariseClicks } from "@/lib/journeys/interest-rules"
import type { Enrollment, Lead, StepResult } from "@/lib/journeys/engine"
import type { JourneyNode } from "@/lib/journeys/graph"

/** Every real click this lead made on this journey's emails (scanner clicks and unsubscribe links already excluded), oldest first. */
export async function journeyClicks(enrollmentId: string): Promise<{ url: string; at: Date }[]> {
  const messages = await prisma.journeyMessage.findMany({ where: { enrollmentId, status: "SENT" }, select: { id: true, sentAt: true, trackedUrl: true } })
  if (!messages.length) return []
  const byId = new Map(messages.map((message) => [message.id, message]))
  const events = await prisma.journeyMessageEvent.findMany({ where: { messageId: { in: messages.map((message) => message.id) }, type: "CLICKED" }, select: { messageId: true, url: true, occurredAt: true }, orderBy: { occurredAt: "asc" }, take: 1000 })
  const clicks: { url: string; at: Date }[] = []
  for (const event of events) {
    const message = byId.get(event.messageId)
    if (!message || !event.url) continue
    if (isEngagementClick({ clickMode: "any", trackedUrl: message.trackedUrl, clickedUrl: event.url, sentAt: message.sentAt, clickedAt: event.occurredAt })) clicks.push({ url: event.url, at: event.occurredAt })
  }
  return clicks
}

/**
 * "Mark as interested": the lead is flagged with how keen they are and why, so telecallers see it and the call list puts them first.
 * With "push" on (the default) the lead also lands on a person: a lead with no owner goes to whoever has the fewest open leads,
 * and a lead that already has an owner stays with that owner, who is told and gets it due now.
 */
export async function executeMarkInterest(enrollment: Enrollment, lead: Lead, node: JourneyNode): Promise<StepResult> {
  const config = node.config as { level?: unknown; push?: unknown; note?: unknown }
  const level = isInterestLevel(config.level) ? config.level : "VERY_INTERESTED"
  const push = config.push !== false
  const note = typeof config.note === "string" ? config.note : undefined

  const [clicks, current] = await Promise.all([
    journeyClicks(enrollment.id),
    prisma.lead.findUnique({ where: { id: lead.id }, select: { interestLevel: true, assignedToId: true, nextFollowUpAt: true, name: true } }),
  ])
  if (!current) return { kind: "exit", reason: "lead_removed" }

  // Someone who keeps clicking is back, even if they had been set aside as inactive. The note below tells their owner.
  await wakeLead({ organizationId: enrollment.organizationId, leadId: lead.id, reason: "clicked_email" }).catch(() => undefined)

  const reason = interestReason({ journeyName: enrollment.journey.name, summary: summariseClicks(clicks), note })
  const newLevel = raisedInterest(current.interestLevel, level)
  const now = new Date()
  await prisma.lead.update({
    where: { id: lead.id },
    data: { interestLevel: newLevel, interestJourneyId: enrollment.journeyId, ...(replacesReason(current.interestLevel, level) ? { interestReason: reason, interestAt: now } : {}) },
  })
  await logLeadEvent({ organizationId: enrollment.organizationId, leadId: lead.id, type: "INTEREST", ownerId: current.assignedToId, summary: `${INTEREST_LABEL[newLevel]}: ${reason}` })
  if (!push) return { kind: "advance", handle: "default" }

  let ownerId = current.assignedToId
  if (!ownerId) {
    await assignUnowned(enrollment.organizationId, [lead.id]).catch(() => undefined)
    ownerId = (await prisma.lead.findUnique({ where: { id: lead.id }, select: { assignedToId: true } }))?.assignedToId ?? null
  }
  // Due now, and flagged for follow-up, so it sits at the top of the owner's Today list. A nearer follow-up they already set stays.
  await prisma.lead.update({ where: { id: lead.id }, data: { needsFollowUpAt: now, ...(!current.nextFollowUpAt || current.nextFollowUpAt > now ? { nextFollowUpAt: now } : {}) } })

  const who = current.name ?? "A lead"
  const dedupeKey = `journey-interest:${enrollment.id}:${node.id}`
  if (ownerId) {
    await notify({ recipientId: ownerId, organizationId: enrollment.organizationId, type: "LEAD_INTERESTED", priority: "IMPORTANT", title: `${INTEREST_LABEL[newLevel]}: call ${who} now`, body: reason, href: `/dashboard/calls/${lead.id}`, dedupeKey: `${dedupeKey}:${ownerId}` })
  } else {
    // Nobody could be given the lead (automatic assignment is off, or no telecaller is available): the managers are told instead.
    const managers = await prisma.membership.findMany({ where: { organizationId: enrollment.organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
    await Promise.all(managers.map(({ userId }) => notify({ recipientId: userId, organizationId: enrollment.organizationId, type: "LEAD_INTERESTED", priority: "IMPORTANT", title: `${who} is ${INTEREST_LABEL[newLevel].toLowerCase()} and has no telecaller`, body: reason, href: `/dashboard/calls/${lead.id}`, dedupeKey: `${dedupeKey}:${userId}` })))
  }
  return { kind: "advance", handle: "default" }
}
