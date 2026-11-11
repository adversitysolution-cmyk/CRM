import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { notify } from "@/lib/notifications"
import { formatDateInZone } from "@/lib/timezone"
import { addWorkingMinutes, isOpenAt, parseBusinessHours, workingWaitMinutes } from "@/lib/business-hours"
import { assignUnowned, handOver, chooseAssignee } from "@/lib/lead-assignment"
import { logLeadEvent } from "@/lib/lead-events"
import { formatWait } from "@/lib/lead-reply"
import { formatMinutes } from "@/lib/response-stats"
import { markDormantLeads } from "@/lib/dormant"
import { purgeOldVisits } from "@/lib/site-tracking"
import { refreshStaleNumbers } from "@/lib/whatsapp/readiness-service"

/**
 * The safety net behind "no lead is left without an owner or an answer". Meant to run every minute or so.
 * Each step is safe to repeat; every note it leaves carries a key, so a re-run never nags.
 */

const RECENT_DAYS = 14
const BATCH = 200

async function managersOf(organizationId: string) {
  return prisma.membership.findMany({ where: { organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
}

async function tellManagers(organizationId: string, note: { type: string; priority?: "NORMAL" | "IMPORTANT" | "CRITICAL"; title: string; body: string; href: string; key: string }) {
  for (const { userId } of await managersOf(organizationId)) {
    const dedupeKey = `${note.key}:${userId}`
    if (await prisma.notification.findUnique({ where: { dedupeKey }, select: { id: true } })) continue
    await notify({ recipientId: userId, organizationId, type: note.type, priority: note.priority ?? "IMPORTANT", title: note.title, body: note.body, href: note.href, dedupeKey })
  }
}

/** Open leads nobody owns get an owner. If there is nobody to give them to, the owners are told once a day. */
async function giveOwnersToUnowned(only?: string) {
  const orgs = await prisma.organization.findMany({ where: { autoAssignLeads: true, subscriptionStatus: { not: "SUSPENDED" }, ...(only ? { id: only } : {}) }, select: { id: true, timezone: true } })
  let assigned = 0
  for (const org of orgs) {
    const unowned = await prisma.lead.findMany({
      where: {
        organizationId: org.id,
        assignedToId: null,
        importId: null,
        receivedAt: { gt: new Date(Date.now() - RECENT_DAYS * 86_400_000) },
        dormantAt: null,
        OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } }],
      },
      select: { id: true },
      orderBy: { receivedAt: "asc" },
      take: BATCH,
    })
    if (!unowned.length) continue
    const result = await assignUnowned(org.id, unowned.map((lead) => lead.id))
    assigned += result.assigned
    if (result.nobodyAvailable > 0) {
      const day = formatDateInZone(new Date(), org.timezone)
      await tellManagers(org.id, {
        type: "LEADS_UNOWNED",
        title: `${result.nobodyAvailable} lead${result.nobodyAvailable === 1 ? " has" : "s have"} no owner`,
        body: "Nobody is available to receive new leads. Add a telecaller, switch someone back to available, or choose who gets this pipeline's leads.",
        href: "/dashboard/leads",
        key: `unowned:${org.id}:${day}`,
      })
    }
  }
  return assigned
}

/** A lead whose owner is no longer active goes to someone who is. */
async function moveAwayFromInactiveOwners(only?: string) {
  const stranded = await prisma.lead.findMany({
    where: {
      ...(only ? { organizationId: only } : {}),
      assignedToId: { not: null },
      assignedTo: { active: false },
      organization: { autoAssignLeads: true, subscriptionStatus: { not: "SUSPENDED" } },
      dormantAt: null,
      OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } }],
    },
    select: { id: true, organizationId: true, assignedToId: true },
    take: BATCH,
  })
  let moved = 0
  for (const lead of stranded) {
    const next = await handOver({ organizationId: lead.organizationId, leadId: lead.id, fromUserId: lead.assignedToId, reason: "their previous owner is no longer active" })
    if (next) moved++
  }
  return moved
}

/**
 * A customer wrote and the reply deadline passed, or the owner is away. The owner and the managers are told; with the
 * setting on, the lead goes to the next available person who gets a fresh deadline. This happens once per message.
 */
async function escalateLateReplies(only?: string) {
  const now = new Date()
  const late = await prisma.lead.findMany({
    where: {
      ...(only ? { organizationId: only } : {}),
      awaitingReplySince: { not: null },
      replyEscalatedAt: null,
      organization: { subscriptionStatus: { not: "SUSPENDED" } },
      OR: [{ replyDueAt: { lt: now } }, { assignedTo: { active: false } }, { assignedTo: { memberships: { some: { availableForLeads: false } } } }],
    },
    select: { id: true, name: true, organizationId: true, assignedToId: true, awaitingReplySince: true, arrivedWhileClosed: true, organization: { select: { reassignOnMiss: true, autoAssignLeads: true, firstResponseMinutes: true, businessHours: true, timezone: true } } },
    take: BATCH,
  })
  let escalated = 0
  for (const lead of late) {
    const org = lead.organization
    // The owner may be away rather than slow.
    const owner = lead.assignedToId ? await prisma.membership.findFirst({ where: { organizationId: lead.organizationId, userId: lead.assignedToId }, select: { availableForLeads: true, user: { select: { name: true, active: true } } } }) : null
    const ownerGone = !owner || !owner.user.active || !owner.availableForLeads
    const stillWaiting = lead.awaitingReplySince ? formatWait(now.getTime() - lead.awaitingReplySince.getTime()) : "a while"
    const claimed = await prisma.lead.updateMany({ where: { id: lead.id, replyEscalatedAt: null }, data: { replyEscalatedAt: now } })
    if (claimed.count === 0) continue
    escalated++
    const whoWaited = owner?.user.name ? `${owner.user.name} has not replied` : "Nobody owns this lead"
    await logLeadEvent({ organizationId: lead.organizationId, leadId: lead.id, type: "REPLY_OVERDUE", ownerId: lead.assignedToId, minutes: lead.awaitingReplySince ? workingWaitMinutes(parseBusinessHours(org.businessHours), org.timezone, lead.awaitingReplySince, now) : null, summary: `${lead.name ?? "The customer"} has waited ${stillWaiting} for a reply${ownerGone && owner ? ` and ${owner.user.name} is away` : ""}` })
    const href = `/dashboard/calls/${lead.id}`
    if (lead.assignedToId && !ownerGone) {
      await notify({ recipientId: lead.assignedToId, organizationId: lead.organizationId, type: "REPLY_OVERDUE", priority: "CRITICAL", title: "A customer is still waiting", body: `${lead.name ?? "A lead"} wrote ${stillWaiting} ago and has had no reply.`, href, dedupeKey: `reply-overdue:${lead.id}:${lead.awaitingReplySince?.toISOString()}:owner` })
    }
    let handedTo: string | null = null
    if ((org.reassignOnMiss && org.autoAssignLeads) || ownerGone) {
      const next = await handOver({ organizationId: lead.organizationId, leadId: lead.id, fromUserId: lead.assignedToId, reason: ownerGone ? "the owner is away" : `no reply within ${org.firstResponseMinutes} minutes` })
      if (next) {
        handedTo = next.name
        // The new owner gets a fresh deadline, counted in working time.
        await prisma.lead.update({ where: { id: lead.id }, data: { replyDueAt: addWorkingMinutes(parseBusinessHours(org.businessHours), org.timezone, now, org.firstResponseMinutes) } })
      }
    }
    await tellManagers(lead.organizationId, {
      type: "REPLY_OVERDUE",
      title: "A customer is waiting too long",
      body: `${whoWaited}. ${lead.name ?? "The lead"} wrote ${stillWaiting} ago.${handedTo ? ` It was handed to ${handedTo}.` : ""}`,
      href,
      key: `reply-overdue:${lead.id}:${lead.awaitingReplySince?.toISOString()}`,
    })
  }
  return escalated
}

/**
 * Once the team opens, each person is told once about messages that came in overnight, and the managers get one total.
 * Those leads already sit at the top of the Today list; this is the nudge that says so.
 */
async function nudgeAboutOvernight(only?: string, at?: Date) {
  const now = at ?? new Date()
  const orgs = await prisma.organization.findMany({ where: { ...(only ? { id: only } : {}), businessHours: { not: Prisma.DbNull }, subscriptionStatus: { not: "SUSPENDED" }, leads: { some: { awaitingReplySince: { not: null }, arrivedWhileClosed: true } } }, select: { id: true, timezone: true, businessHours: true } })
  let sent = 0
  for (const org of orgs) {
    const hours = parseBusinessHours(org.businessHours)
    if (!hours || !isOpenAt(hours, org.timezone, now)) continue
    const day = formatDateInZone(now, org.timezone)
    const waiting = await prisma.lead.findMany({ where: { organizationId: org.id, awaitingReplySince: { not: null }, arrivedWhileClosed: true }, select: { id: true, name: true, assignedToId: true }, orderBy: { awaitingReplySince: "asc" } })
    const byOwner = new Map<string, typeof waiting>()
    for (const lead of waiting) {
      if (!lead.assignedToId) continue
      byOwner.set(lead.assignedToId, [...(byOwner.get(lead.assignedToId) ?? []), lead])
    }
    for (const [userId, leads] of byOwner) {
      const dedupeKey = `overnight:${userId}:${day}`
      if (await prisma.notification.findUnique({ where: { dedupeKey }, select: { id: true } })) continue
      const names = leads.slice(0, 3).map((lead) => lead.name ?? "A lead").join(", ")
      await notify({ recipientId: userId, organizationId: org.id, type: "OVERNIGHT_MESSAGES", priority: "CRITICAL", title: `${leads.length} overnight message${leads.length === 1 ? "" : "s"} waiting for you`, body: `${names}${leads.length > 3 ? " and more" : ""}. They wrote while we were closed. Reply to these first.`, href: "/dashboard/today", dedupeKey })
      sent++
    }
    await tellManagers(org.id, { type: "OVERNIGHT_MESSAGES", priority: "NORMAL", title: `${waiting.length} overnight message${waiting.length === 1 ? "" : "s"} across the team`, body: "Customers wrote while we were closed. Each is with its owner and shown first on their Today list.", href: "/dashboard/today", key: `overnight-team:${org.id}:${day}` })
  }
  return sent
}

/** `only` limits the run to one workspace (used by tests); `at` is the moment to treat as now for the overnight nudge. */
/**
 * One short note a day for the owners and admins, once the team is open: what came in and was answered yesterday,
 * and what needs them right now. So nobody has to open a report to know whether the day starts well.
 */
async function sendManagerDigest(only?: string, at?: Date) {
  const now = at ?? new Date()
  const orgs = await prisma.organization.findMany({ where: { ...(only ? { id: only } : {}), subscriptionStatus: { not: "SUSPENDED" }, leads: { some: {} } }, select: { id: true, timezone: true, businessHours: true, firstResponseMinutes: true } })
  let sent = 0
  for (const org of orgs) {
    const hours = parseBusinessHours(org.businessHours)
    if (!isOpenAt(hours, org.timezone, now)) continue
    // A team with no set hours is always "open", so wait for a sensible morning hour instead of writing at midnight.
    if (!hours && Number(new Intl.DateTimeFormat("en-US", { timeZone: org.timezone, hour: "numeric", hour12: false }).format(now)) % 24 < 9) continue
    const day = formatDateInZone(now, org.timezone)
    const dedupeBase = `manager-digest:${org.id}:${day}`
    const managers = await managersOf(org.id)
    if (!managers.length) continue
    if (await prisma.notification.findUnique({ where: { dedupeKey: `${dedupeBase}:${managers[0].userId}` }, select: { id: true } })) continue
    const since = new Date(now.getTime() - 24 * 3_600_000)
    const open = { dormantAt: null, OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] as ("CONVERTED" | "NOT_INTERESTED" | "LOST")[] } }] }
    const [newLeads, replies, unowned, waiting, late] = await Promise.all([
      prisma.lead.count({ where: { organizationId: org.id, receivedAt: { gte: since } } }),
      prisma.leadEvent.findMany({ where: { organizationId: org.id, type: "REPLIED", createdAt: { gte: since } }, select: { minutes: true } }),
      prisma.lead.count({ where: { organizationId: org.id, assignedToId: null, ...open } }),
      prisma.lead.count({ where: { organizationId: org.id, awaitingReplySince: { not: null }, ...open } }),
      prisma.lead.count({ where: { organizationId: org.id, awaitingReplySince: { not: null }, replyDueAt: { lt: now }, ...open } }),
    ])
    const waits = replies.map((row) => row.minutes).filter((minutes): minutes is number => minutes !== null)
    const average = waits.length ? Math.round(waits.reduce((sum, minutes) => sum + minutes, 0) / waits.length) : null
    const parts = [
      `Yesterday: ${newLeads} new lead${newLeads === 1 ? "" : "s"}, ${replies.length} customer${replies.length === 1 ? "" : "s"} answered${average !== null ? ` in ${formatMinutes(average)} on average` : ""}.`,
      waiting || unowned || late ? `Right now: ${waiting} waiting for a reply${late ? ` (${late} past the deadline)` : ""}${unowned ? `, ${unowned} with no owner` : ""}.` : "Right now: nobody is waiting and every lead has an owner.",
    ]
    for (const { userId } of managers) {
      await notify({ recipientId: userId, organizationId: org.id, type: "MANAGER_DIGEST", priority: late || unowned ? "IMPORTANT" : "NORMAL", title: late || unowned ? "Your team needs you today" : "Your team is on track", body: parts.join(" "), href: "/dashboard/team-board", dedupeKey: `${dedupeBase}:${userId}` })
      sent++
    }
  }
  return sent
}

/** Setting leads aside as inactive only needs doing now and then, not every minute. */
let lastDormantRun = 0

export async function runOwnershipChecks(options: { only?: string; at?: Date } = {}) {
  const unowned = await giveOwnersToUnowned(options.only)
  const stranded = await moveAwayFromInactiveOwners(options.only)
  const escalated = await escalateLateReplies(options.only)
  const nudged = await nudgeAboutOvernight(options.only, options.at)
  const digests = await sendManagerDigest(options.only, options.at)
  let inactive = 0
  if (options.only || Date.now() - lastDormantRun > 3_600_000) {
    if (!options.only) lastDormantRun = Date.now()
    inactive = (await markDormantLeads({ only: options.only, now: options.at })).marked
    if (!options.only) await purgeOldVisits().catch(() => 0)
    if (!options.only) await refreshStaleNumbers().catch(() => 0)
  }
  return { assigned: unowned, movedFromInactive: stranded, escalated, nudged, digests, inactive }
}

export { chooseAssignee }
