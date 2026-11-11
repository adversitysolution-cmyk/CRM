import "server-only"
import { prisma } from "@/lib/db"
import { logLeadEvent } from "@/lib/lead-events"
import { enrollLeads } from "@/lib/journeys/enroll"
import { parseStoredGraph } from "@/lib/journeys/graph"
import { planSchedule } from "@/lib/journeys/plan-schedule"

/**
 * What a person can do to one lead's plan without touching the plan itself: move the next step earlier or later, skip it,
 * or put the lead on a different plan. The plan stays exactly as the owner built it; only this lead's place in it changes.
 */

const LIVE = ["ACTIVE", "WAITING", "ON_HOLD"] as const
const MAX_SHIFT_DAYS = 30
export type AdjustResult = { ok: true; message: string } | { ok: false; message: string }

async function loadEnrollment(organizationId: string, leadId: string, enrollmentId: string) {
  return prisma.journeyEnrollment.findFirst({
    where: { id: enrollmentId, organizationId, leadId, status: { in: [...LIVE] } },
    include: { journey: { select: { name: true, isPlan: true } }, version: { select: { graph: true } } },
  })
}

/** Moves the lead's next step earlier (negative) or later (positive) by whole days. A step is never moved into the past: the earliest is a minute from now. */
export async function shiftNextStep(input: { organizationId: string; leadId: string; enrollmentId: string; days: number; actorId: string }): Promise<AdjustResult> {
  const days = Math.trunc(input.days)
  if (!days || Math.abs(days) > MAX_SHIFT_DAYS) return { ok: false, message: `Choose between 1 and ${MAX_SHIFT_DAYS} days` }
  const enrollment = await loadEnrollment(input.organizationId, input.leadId, input.enrollmentId)
  if (!enrollment) return { ok: false, message: "That plan is no longer running for this lead" }
  const now = Date.now()
  const delta = days * 86_400_000
  if (enrollment.status === "ON_HOLD") {
    await prisma.journeyEnrollment.updateMany({ where: { id: enrollment.id, status: "ON_HOLD" }, data: { heldRemainingMinutes: Math.max(0, (enrollment.heldRemainingMinutes ?? 0) + days * 1440) } })
  } else {
    if (!enrollment.nextRunAt) return { ok: false, message: "There is no timed step to move" }
    await prisma.journeyEnrollment.updateMany({ where: { id: enrollment.id, status: { in: ["ACTIVE", "WAITING"] } }, data: { nextRunAt: new Date(Math.max(now + 60_000, enrollment.nextRunAt.getTime() + delta)) } })
  }
  const text = `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ${days > 0 ? "later" : "earlier"}`
  await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "PLAN_ADJUSTED", actorId: input.actorId, summary: `Next step of “${enrollment.journey.name}” moved ${text}` })
  return { ok: true, message: `Next step moved ${text}` }
}

/** Skips the step the lead is waiting at (or the wait before it) and carries on from the one after. Not available on a yes/no decision. */
export async function skipStep(input: { organizationId: string; leadId: string; enrollmentId: string; actorId: string }): Promise<AdjustResult> {
  const enrollment = await loadEnrollment(input.organizationId, input.leadId, input.enrollmentId)
  if (!enrollment) return { ok: false, message: "That plan is no longer running for this lead" }
  const graph = parseStoredGraph(enrollment.version.graph)
  const node = graph.nodes.find((item) => item.id === enrollment.currentNodeId)
  if (!node) return { ok: false, message: "This lead has no step to skip" }
  if (node.type === "rule.condition") return { ok: false, message: "This is a yes/no decision, not a step. It will pick its own way" }
  const next = graph.edges.find((edge) => edge.source === node.id && edge.sourceHandle === "default")?.target ?? null
  const now = new Date()
  if (!next) {
    await prisma.journeyEnrollment.updateMany({ where: { id: enrollment.id, status: { in: [...LIVE] } }, data: { status: "COMPLETED", completedAt: now, nextRunAt: null, waitingMessageId: null, claimedAt: null, heldAt: null, heldReason: null, heldFromStatus: null, heldRemainingMinutes: null } })
  } else if (enrollment.status === "ON_HOLD") {
    await prisma.journeyEnrollment.updateMany({ where: { id: enrollment.id, status: "ON_HOLD" }, data: { currentNodeId: next, heldRemainingMinutes: 0, waitingMessageId: null } })
  } else {
    await prisma.journeyEnrollment.updateMany({ where: { id: enrollment.id, status: { in: ["ACTIVE", "WAITING"] } }, data: { status: "ACTIVE", currentNodeId: next, nextRunAt: new Date(now.getTime() + 60_000), waitingMessageId: null, claimedAt: null, attempts: 0 } })
  }
  await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "PLAN_ADJUSTED", actorId: input.actorId, summary: `Skipped a step of “${enrollment.journey.name}”` })
  return { ok: true, message: "Step skipped" }
}

/** Takes the lead out of the plan it is in and starts it on another. The old plan is marked as switched, so its results stay honest. */
export async function switchPlan(input: { organizationId: string; leadId: string; toJourneyId: string; actorId: string }): Promise<AdjustResult> {
  const target = await prisma.journey.findFirst({ where: { id: input.toJourneyId, organizationId: input.organizationId, isPlan: true, status: "ACTIVE", activeVersionId: { not: null } }, select: { id: true, name: true, activeVersion: { select: { id: true, graph: true } } } })
  if (!target?.activeVersion) return { ok: false, message: "That plan is not live" }
  const current = await prisma.journeyEnrollment.findMany({ where: { organizationId: input.organizationId, leadId: input.leadId, status: { in: [...LIVE] }, journey: { isPlan: true } }, select: { id: true, journeyId: true, journey: { select: { name: true } } } })
  if (current.some((row) => row.journeyId === target.id)) return { ok: false, message: "The lead is already on that plan" }
  const graph = parseStoredGraph(target.activeVersion.graph)
  const alreadyHadIt = await prisma.journeyEnrollment.findFirst({ where: { journeyId: target.id, leadId: input.leadId }, select: { id: true } })
  if (alreadyHadIt) return { ok: false, message: "The lead has been on that plan before, and a lead can only join a plan once" }
  const result = await enrollLeads({ organizationId: input.organizationId, journeyId: target.id, versionId: target.activeVersion.id, graph, leadIds: [input.leadId] })
  if (result.enrolled === 0) return { ok: false, message: "That plan cannot reach this lead (it needs a phone number or an email address)" }
  const now = new Date()
  for (const row of current) {
    await prisma.journeyEnrollment.updateMany({ where: { id: row.id, status: { in: [...LIVE] } }, data: { status: "EXITED", exitReason: "switched_plan", completedAt: now, nextRunAt: null, waitingMessageId: null, claimedAt: null, heldAt: null, heldReason: null, heldFromStatus: null, heldRemainingMinutes: null } })
  }
  const days = planSchedule(graph).days
  await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "PLAN_ADJUSTED", actorId: input.actorId, summary: `${current.length ? `Moved from “${current.map((row) => row.journey.name).join(", ")}” to` : "Started"} “${target.name}” (${days} day${days === 1 ? "" : "s"})` })
  return { ok: true, message: `Now on “${target.name}”` }
}
