import "server-only"
import { prisma } from "@/lib/db"
import { addWorkingMinutes, isOpenAt, parseBusinessHours, workingWaitMinutes } from "@/lib/business-hours"
import { logLeadEvent } from "@/lib/lead-events"
import { holdLeadAutomation } from "@/lib/journeys/hold"
import { wakeLead } from "@/lib/dormant"

/** "5 min", "2 h 10 min", "1 day 3 h": how long a customer waited, in words a person reads. */
export function formatWait(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`
  const days = Math.floor(hours / 24)
  return hours % 24 ? `${days} day${days === 1 ? "" : "s"} ${hours % 24} h` : `${days} day${days === 1 ? "" : "s"}`
}

/**
 * A customer wrote and nobody has answered. Starts the reply clock: the deadline counts working time only,
 * so a message at 10 pm is due 15 minutes after opening, not at 10:15 pm. Only the first unanswered message starts the clock.
 * Returns whether the team was closed when the message arrived.
 */
export async function markAwaitingReply(input: { organizationId: string; leadId: string; at: Date }): Promise<{ closed: boolean }> {
  const org = await prisma.organization.findUnique({ where: { id: input.organizationId }, select: { businessHours: true, timezone: true, firstResponseMinutes: true } })
  if (!org) return { closed: false }
  const hours = parseBusinessHours(org.businessHours)
  const closed = !isOpenAt(hours, org.timezone, input.at)
  const dueAt = addWorkingMinutes(hours, org.timezone, input.at, org.firstResponseMinutes)
  await prisma.lead.updateMany({
    where: { id: input.leadId, organizationId: input.organizationId, awaitingReplySince: null },
    data: { awaitingReplySince: input.at, arrivedWhileClosed: closed, replyDueAt: dueAt, replyEscalatedAt: null },
  })
  return { closed }
}

/**
 * A person answered (a message, an email or a call). Stops the reply clock and notes how long the customer waited.
 * Always records that the lead was contacted, so its health and the "new, nobody has spoken to them" list stay true.
 */
export async function markReplied(input: { organizationId: string; leadId: string; actorId: string }) {
  const now = new Date()
  const lead = await prisma.lead.findFirst({ where: { id: input.leadId, organizationId: input.organizationId }, select: { awaitingReplySince: true, arrivedWhileClosed: true } })
  if (!lead) return
  // Talking to an inactive lead makes it active again.
  await wakeLead({ organizationId: input.organizationId, leadId: input.leadId, reason: "contacted", actorId: input.actorId }).catch((error) => console.error("wake_failed", error))
  // A person is now talking to this lead: automatic messages step aside until someone resumes them.
  await holdLeadAutomation({ organizationId: input.organizationId, leadId: input.leadId, reason: "person_contacted", actorId: input.actorId }).catch((error) => console.error("hold_failed", error))
  const cleared = await prisma.lead.updateMany({
    where: { id: input.leadId, awaitingReplySince: { not: null } },
    data: { awaitingReplySince: null, arrivedWhileClosed: false, replyDueAt: null, replyEscalatedAt: null, lastContactedAt: now },
  })
  if (cleared.count === 0) {
    await prisma.lead.update({ where: { id: input.leadId }, data: { lastContactedAt: now } })
    return
  }
  if (lead.awaitingReplySince) {
    const org = await prisma.organization.findUnique({ where: { id: input.organizationId }, select: { businessHours: true, timezone: true } })
    await logLeadEvent({
      organizationId: input.organizationId,
      leadId: input.leadId,
      type: "REPLIED",
      actorId: input.actorId,
      ownerId: input.actorId,
      minutes: org ? workingWaitMinutes(parseBusinessHours(org.businessHours), org.timezone, lead.awaitingReplySince, now) : Math.round((now.getTime() - lead.awaitingReplySince.getTime()) / 60_000),
      summary: `Replied after ${formatWait(now.getTime() - lead.awaitingReplySince.getTime())}${lead.arrivedWhileClosed ? " (message came in while closed)" : ""}`,
    })
  }
}

/** A lead was handed to someone new by hand. If a customer is waiting, the new person gets a fresh deadline, counted in working time. */
export async function restartReplyClock(organizationId: string, leadIds: string[]) {
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { businessHours: true, timezone: true, firstResponseMinutes: true } })
  if (!org) return
  const dueAt = addWorkingMinutes(parseBusinessHours(org.businessHours), org.timezone, new Date(), org.firstResponseMinutes)
  await prisma.lead.updateMany({ where: { id: { in: leadIds }, organizationId, awaitingReplySince: { not: null } }, data: { replyDueAt: dueAt, replyEscalatedAt: null } })
}
