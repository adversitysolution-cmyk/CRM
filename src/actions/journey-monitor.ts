"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { getEnrollmentTimeline, getJourneyStats } from "@/lib/queries/journey-stats"
import type { ActionResult } from "@/actions/auth"

function requireManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") throw new Error("Only workspace owners and admins can manage journeys")
}

export async function getJourneyLiveStats(journeyId: string) {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  if (typeof journeyId !== "string" || !journeyId || journeyId.length > 64) return null
  const journey = await prisma.journey.findFirst({ where: { id: journeyId, organizationId: organization.id, status: { not: "ARCHIVED" } }, select: { id: true } })
  if (!journey) return null
  return getJourneyStats(organization.id, journey.id)
}

export async function getEnrollmentTimelineAction(enrollmentId: string) {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  if (typeof enrollmentId !== "string" || !enrollmentId || enrollmentId.length > 64) return null
  return getEnrollmentTimeline(organization.id, enrollmentId)
}

/**
 * Puts a failed lead back in the queue. If a worker died around the SMTP call
 * the email may or may not have been delivered, so the person must say which:
 * "mark_sent" continues without resending, "resend" sends it again.
 */
export async function retryEnrollment(enrollmentId: string, mode: "retry" | "mark_sent" | "resend" = "retry"): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  if (typeof enrollmentId !== "string" || !enrollmentId || enrollmentId.length > 64 || !["retry", "mark_sent", "resend"].includes(mode)) return { ok: false, message: "Invalid request" }
  const enrollment = await prisma.journeyEnrollment.findFirst({
    where: { id: enrollmentId, organizationId: organization.id, status: "FAILED", journey: { status: { not: "ARCHIVED" } } },
    select: { id: true, journeyId: true },
  })
  if (!enrollment) return { ok: false, message: "Only a failed lead can be retried" }
  const unknown = await prisma.journeyMessage.findFirst({ where: { enrollmentId, status: "QUEUED" }, select: { id: true } })
  if (unknown && mode === "retry") return { ok: false, message: "Choose whether the email was delivered or should be sent again" }
  if (unknown && mode === "mark_sent") {
    await prisma.$transaction([
      prisma.journeyMessage.update({ where: { id: unknown.id }, data: { status: "SENT", sentAt: new Date(), lastError: null } }),
      prisma.journeyMessageEvent.create({ data: { messageId: unknown.id, type: "SENT", occurredAt: new Date() } }),
    ])
  } else if (unknown) {
    await prisma.journeyMessage.update({ where: { id: unknown.id }, data: { status: "FAILED", lastError: "Resend approved after unknown delivery outcome" } })
  }
  const changed = await prisma.journeyEnrollment.updateMany({
    where: { id: enrollment.id, organizationId: organization.id, status: "FAILED" },
    data: { status: "ACTIVE", attempts: 0, lastError: null, nextRunAt: new Date(), claimedAt: null },
  })
  if (!changed.count) return { ok: false, message: "This lead changed. Refresh and try again" }
  revalidatePath(`/dashboard/journeys/${enrollment.journeyId}/activity`)
  return { ok: true }
}

export async function removeFromJourney(enrollmentId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  if (typeof enrollmentId !== "string" || !enrollmentId || enrollmentId.length > 64) return { ok: false, message: "Invalid request" }
  const enrollment = await prisma.journeyEnrollment.findFirst({ where: { id: enrollmentId, organizationId: organization.id }, select: { id: true, journeyId: true } })
  if (!enrollment) return { ok: false, message: "Lead not found in this journey" }
  const changed = await prisma.journeyEnrollment.updateMany({
    where: { id: enrollment.id, organizationId: organization.id, status: { in: ["ACTIVE", "WAITING", "FAILED"] } },
    data: { status: "EXITED", exitReason: "removed_manually", completedAt: new Date(), nextRunAt: null, waitingMessageId: null, claimedAt: null },
  })
  if (!changed.count) return { ok: false, message: "This lead has already finished the journey" }
  revalidatePath(`/dashboard/journeys/${enrollment.journeyId}/activity`)
  return { ok: true }
}
