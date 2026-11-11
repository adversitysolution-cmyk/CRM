import "server-only"
import { prisma } from "@/lib/db"
import { logLeadEvent } from "@/lib/lead-events"
import { holdsOnContact } from "@/lib/journeys/hold-setting"
import { HOLD_REASON_TEXT, remainingMinutes, resumeAt } from "@/lib/journeys/whatsapp-rules"

/**
 * Human takeover. When a person gets in touch with a lead (or the lead writes back), the journeys running for that lead are put on
 * hold, so an automatic message never lands on top of a real conversation. Nothing is lost: each journey remembers where it was and
 * how long was left on its timer, and someone can resume it, or stop it for good.
 */

/** A journey started this recently is left alone when a person gets in touch (see below). */
const JUST_STARTED_MS = 2 * 60_000

export async function holdLeadAutomation(input: { organizationId: string; leadId: string; reason: "customer_replied" | "person_contacted"; actorId?: string | null }): Promise<number> {
  const rows = await prisma.journeyEnrollment.findMany({
    where: { organizationId: input.organizationId, leadId: input.leadId, status: { in: ["ACTIVE", "WAITING"] } },
    select: { id: true, status: true, nextRunAt: true, enrolledAt: true, journey: { select: { name: true, settings: true } } },
  })
  const now = new Date()
  const held: string[] = []
  for (const row of rows) {
    if (!holdsOnContact(row.journey.settings)) continue
    // A journey that started a moment ago was most likely started by the very thing the person just did (a call that moved the lead into a stage), so it is not put on hold.
    if (input.reason === "person_contacted" && now.getTime() - row.enrolledAt.getTime() < JUST_STARTED_MS) continue
    const done = await prisma.journeyEnrollment.updateMany({
      where: { id: row.id, status: { in: ["ACTIVE", "WAITING"] } },
      data: { status: "ON_HOLD", heldAt: now, heldReason: input.reason, heldFromStatus: row.status, heldRemainingMinutes: remainingMinutes(row.nextRunAt, now), nextRunAt: null, claimedAt: null },
    })
    if (done.count) held.push(row.journey.name)
  }
  if (held.length) {
    await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "AUTOMATION_HELD", actorId: input.actorId ?? null, summary: `Automatic messages paused (${held.join(", ")}) because ${HOLD_REASON_TEXT[input.reason]}` })
  }
  return held.length
}

/** Lets the journeys carry on from where they stopped, after a short pause so nothing lands right on top of the person's last message. */
export async function resumeLeadAutomation(input: { organizationId: string; leadId: string; actorId: string }): Promise<number> {
  const rows = await prisma.journeyEnrollment.findMany({
    where: { organizationId: input.organizationId, leadId: input.leadId, status: "ON_HOLD" },
    select: { id: true, heldFromStatus: true, heldRemainingMinutes: true, journey: { select: { name: true } } },
  })
  const now = new Date()
  const resumed: string[] = []
  for (const row of rows) {
    const done = await prisma.journeyEnrollment.updateMany({
      where: { id: row.id, status: "ON_HOLD" },
      data: { status: row.heldFromStatus === "WAITING" ? "WAITING" : "ACTIVE", nextRunAt: resumeAt(row.heldRemainingMinutes, now), resumedAt: now, heldAt: null, heldReason: null, heldFromStatus: null, heldRemainingMinutes: null, claimedAt: null },
    })
    if (done.count) resumed.push(row.journey.name)
  }
  if (resumed.length) await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "AUTOMATION_RESUMED", actorId: input.actorId, summary: `Automatic messages resumed (${resumed.join(", ")})` })
  return resumed.length
}

/** Takes the lead out of every journey it is in, for good. */
export async function stopLeadAutomation(input: { organizationId: string; leadId: string; actorId: string }): Promise<number> {
  const rows = await prisma.journeyEnrollment.findMany({
    where: { organizationId: input.organizationId, leadId: input.leadId, status: { in: ["ACTIVE", "WAITING", "ON_HOLD"] } },
    select: { id: true, journey: { select: { name: true } } },
  })
  const now = new Date()
  const stopped: string[] = []
  for (const row of rows) {
    const done = await prisma.journeyEnrollment.updateMany({
      where: { id: row.id, status: { in: ["ACTIVE", "WAITING", "ON_HOLD"] } },
      data: { status: "EXITED", exitReason: "stopped_by_person", completedAt: now, nextRunAt: null, waitingMessageId: null, claimedAt: null, heldAt: null, heldReason: null, heldFromStatus: null, heldRemainingMinutes: null },
    })
    if (done.count) stopped.push(row.journey.name)
  }
  if (stopped.length) await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "AUTOMATION_STOPPED", actorId: input.actorId, summary: `Automatic messages stopped (${stopped.join(", ")})` })
  return stopped.length
}
