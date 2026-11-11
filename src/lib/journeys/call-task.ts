import "server-only"
import { prisma } from "@/lib/db"
import { notify } from "@/lib/notifications"
import { addWorkingMinutes, formatClock, parseBusinessHours } from "@/lib/business-hours"
import { assignUnowned } from "@/lib/lead-assignment"
import { logLeadEvent } from "@/lib/lead-events"
import type { Enrollment, Lead, StepResult } from "@/lib/journeys/engine"
import type { JourneyNode } from "@/lib/journeys/graph"

const DEFAULT_DUE_HOURS = 4

/**
 * "Call task": a plan step that gives the lead's owner a call to make by a set time. The time is counted in opening hours,
 * so a task created at night is due in the morning. The owner is told, the lead shows on their Today list as a follow-up
 * that is due, and the journey carries straight on (add a Wait after it for the time the call needs).
 */
export async function executeCallTask(enrollment: Enrollment, lead: Lead, node: JourneyNode): Promise<StepResult> {
  const config = node.config as { note?: string; dueInHours?: number }
  const dueInHours = Math.min(720, Math.max(1, Number(config.dueInHours) || DEFAULT_DUE_HOURS))
  const note = (config.note ?? "").trim() || "Call this lead"
  const organization = await prisma.organization.findUnique({ where: { id: enrollment.organizationId }, select: { businessHours: true, timezone: true } })
  if (!organization) return { kind: "fail", error: "The workspace no longer exists" }

  // Every lead should have an owner by now. If it somehow does not, give it one so the task has a person to land on.
  let ownerId = lead.assignedToId
  if (!ownerId) {
    await assignUnowned(enrollment.organizationId, [lead.id]).catch(() => undefined)
    ownerId = (await prisma.lead.findUnique({ where: { id: lead.id }, select: { assignedToId: true } }))?.assignedToId ?? null
  }

  const now = new Date()
  const due = addWorkingMinutes(parseBusinessHours(organization.businessHours), organization.timezone, now, dueInHours * 60)
  // The task never pushes a nearer follow-up later: if the owner already planned to call sooner, that stays.
  const current = await prisma.lead.findUnique({ where: { id: lead.id }, select: { nextFollowUpAt: true } })
  if (!current?.nextFollowUpAt || current.nextFollowUpAt > due || current.nextFollowUpAt < now) {
    await prisma.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: due } })
  }

  const dedupeKey = `journey-task:${enrollment.id}:${node.id}`
  const already = await prisma.notification.findFirst({ where: { dedupeKey: ownerId ? `${dedupeKey}:${ownerId}` : dedupeKey }, select: { id: true } })
  if (!already) {
    const who = lead.name ?? "a lead"
    const dueText = `by ${formatClock(due, organization.timezone)}`
    await logLeadEvent({ organizationId: enrollment.organizationId, leadId: lead.id, type: "CALL_TASK", ownerId, summary: `Call task from “${enrollment.journey.name}”: ${note} (${dueText})` })
    if (ownerId) {
      await notify({ recipientId: ownerId, organizationId: enrollment.organizationId, type: "CALL_TASK", priority: "IMPORTANT", title: `Call ${who} ${dueText}`, body: note, href: `/dashboard/calls/${lead.id}`, dedupeKey: `${dedupeKey}:${ownerId}` })
    } else {
      const managers = await prisma.membership.findMany({ where: { organizationId: enrollment.organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
      await Promise.all(managers.map(({ userId }) => notify({ recipientId: userId, organizationId: enrollment.organizationId, type: "CALL_TASK", priority: "IMPORTANT", title: `A call is due for ${who}, and nobody owns the lead`, body: note, href: `/dashboard/calls/${lead.id}`, dedupeKey: `${dedupeKey}:${userId}` })))
    }
  }
  return { kind: "advance", handle: "default" }
}
