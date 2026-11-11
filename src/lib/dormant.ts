import "server-only"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { notify } from "@/lib/notifications"
import { logLeadEvent } from "@/lib/lead-events"
import { formatDateInZone } from "@/lib/timezone"

/**
 * Inactive leads. A lead nobody has spoken to, who has not written back or opened anything we sent, for a long time, is set aside:
 * it leaves the work lists and counts, so the team's day is about people who are still moving. Nothing is deleted, and the lead
 * wakes up by itself the moment the person does something, with its owner told.
 */

const DAY = 86_400_000
const BATCH_PER_ORG = 300

export const dormantCutoff = (now: Date, days: number) => new Date(now.getTime() - days * DAY)

const OPEN: Prisma.LeadWhereInput = {
  OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } }],
}

/**
 * Sets aside the open leads that have been quiet longer than each workspace's limit. Safe to run often: a lead already set aside is skipped.
 * "Quiet" means none of these in that time: the team spoke to them, they wrote back, they opened a link, a follow-up was planned,
 * or a follow-up plan is still running for them.
 */
export async function markDormantLeads(options: { only?: string; now?: Date } = {}): Promise<{ marked: number }> {
  const now = options.now ?? new Date()
  const orgs = await prisma.organization.findMany({
    where: { dormantAfterDays: { gt: 0 }, subscriptionStatus: { not: "SUSPENDED" }, ...(options.only ? { id: options.only } : {}) },
    select: { id: true, timezone: true, dormantAfterDays: true },
  })
  let marked = 0
  for (const org of orgs) {
    const cutoff = dormantCutoff(now, org.dormantAfterDays)
    const quiet = await prisma.lead.findMany({
      where: {
        organizationId: org.id,
        ...OPEN,
        dormantAt: null,
        receivedAt: { lt: cutoff },
        awaitingReplySince: null,
        AND: [
          { OR: [{ lastContactedAt: null }, { lastContactedAt: { lt: cutoff } }] },
          { OR: [{ lastEngagedAt: null }, { lastEngagedAt: { lt: cutoff } }] },
          { OR: [{ nextFollowUpAt: null }, { nextFollowUpAt: { lt: cutoff } }] },
          { OR: [{ wokeAt: null }, { wokeAt: { lt: cutoff } }] },
        ],
        journeyEnrollments: { none: { status: { in: ["ACTIVE", "WAITING", "ON_HOLD"] }, journey: { isPlan: true } } },
        whatsappMessages: { none: { direction: "INBOUND", createdAt: { gte: cutoff } } },
      },
      select: { id: true },
      orderBy: { receivedAt: "asc" },
      take: BATCH_PER_ORG,
    })
    if (!quiet.length) continue
    const ids = quiet.map((lead) => lead.id)
    const done = await prisma.lead.updateMany({ where: { id: { in: ids }, organizationId: org.id, dormantAt: null }, data: { dormantAt: now } })
    if (done.count === 0) continue
    marked += done.count
    await prisma.leadEvent.createMany({ data: ids.map((leadId) => ({ organizationId: org.id, leadId, type: "LEAD_DORMANT", summary: `Set aside as inactive: no contact for ${org.dormantAfterDays} days. It comes back by itself if they get in touch.` })) })
    // One note per workspace per day, not one per lead.
    const day = formatDateInZone(now, org.timezone)
    const managers = await prisma.membership.findMany({ where: { organizationId: org.id, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
    await Promise.all(managers.map(({ userId }) => notify({
      recipientId: userId,
      organizationId: org.id,
      type: "LEADS_INACTIVE",
      title: `${done.count} lead${done.count === 1 ? " was" : "s were"} set aside as inactive`,
      body: `No contact for ${org.dormantAfterDays} days. They no longer show in work lists, and come back on their own if the person gets in touch. You can also reactivate them on the Inactive page.`,
      href: "/dashboard/inactive",
      dedupeKey: `inactive:${org.id}:${day}:${userId}`,
    })))
  }
  return { marked }
}

export type WakeReason = "wrote_back" | "opened_link" | "visited_site" | "clicked_email" | "contacted" | "manual"
const WAKE_TEXT: Record<WakeReason, string> = {
  wrote_back: "wrote to us on WhatsApp",
  opened_link: "opened a link we sent",
  visited_site: "visited your website",
  clicked_email: "clicked links in our emails",
  contacted: "was contacted by the team",
  manual: "was reactivated by hand",
}

/**
 * An inactive lead is active again. Called when the person does something (writes, opens a link) or a team member gets in touch.
 * When it is the person who came back, their owner is told, because that is a good moment to call. Returns whether anything changed.
 */
export async function wakeLead(input: { organizationId: string; leadId: string; reason: WakeReason; actorId?: string | null }): Promise<boolean> {
  const lead = await prisma.lead.findFirst({ where: { id: input.leadId, organizationId: input.organizationId, dormantAt: { not: null } }, select: { id: true, name: true, assignedToId: true, dormantAt: true } })
  if (!lead) return false
  const now = new Date()
  const done = await prisma.lead.updateMany({ where: { id: lead.id, dormantAt: { not: null } }, data: { dormantAt: null, wokeAt: now } })
  if (done.count === 0) return false
  const days = Math.max(1, Math.floor((now.getTime() - (lead.dormantAt as Date).getTime()) / DAY))
  await logLeadEvent({ organizationId: input.organizationId, leadId: lead.id, type: "LEAD_WOKE_UP", actorId: input.actorId ?? null, summary: `Active again: ${lead.name ?? "the lead"} ${WAKE_TEXT[input.reason]}` })
  // A message on WhatsApp already tells the owner on its own, so only a quiet link open needs a note here.
  if (input.reason === "opened_link" || input.reason === "visited_site") {
    const recipients = lead.assignedToId ? [lead.assignedToId] : (await prisma.membership.findMany({ where: { organizationId: input.organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })).map((row) => row.userId)
    await Promise.all(recipients.map((recipientId) => notify({
      recipientId,
      organizationId: input.organizationId,
      type: "LEAD_WOKE_UP",
      priority: "IMPORTANT",
      title: `${lead.name ?? "A lead"} is back`,
      body: `They ${WAKE_TEXT[input.reason]} after ${days} quiet day${days === 1 ? "" : "s"}. A good moment to follow up.`,
      href: `/dashboard/calls/${lead.id}`,
      dedupeKey: `woke:${lead.id}:${recipientId}:${now.toISOString().slice(0, 10)}`,
    })))
  }
  return true
}
