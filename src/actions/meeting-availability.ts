"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import type { ActionResult } from "@/actions/auth"
import { meetingAvailabilitySchema, validateAvailability } from "@/lib/meeting-availability"

export async function setMeetingHostPermission(membershipId: string, enabled: boolean): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can manage meeting hosts" }
  const target = await prisma.membership.findFirst({ where: { id: membershipId, organizationId: organization.id }, include: { user: { select: { active: true } } } })
  if (!target) return { ok: false, message: "This person cannot host meetings" }
  if (membership.role === "ADMIN" && target.role === "OWNER") return { ok: false, message: "Only the owner can change the owner's hosting permission" }
  if (enabled && !target.user.active) return { ok: false, message: "Activate this account before enabling hosting" }
  await prisma.$transaction(async (tx) => {
    await tx.membership.update({ where: { id: target.id }, data: { canHostMeetings: enabled, ...(enabled && target.meetingTimezone === "UTC" ? { meetingTimezone: organization.timezone } : {}) } })
    if (!enabled) await tx.meetingType.updateMany({ where: { organizationId: organization.id, hostId: target.userId }, data: { isActive: false } })
    if (enabled && !target.canHostMeetings && await tx.meetingAvailability.count({ where: { membershipId: target.id } }) === 0) {
      await tx.meetingAvailability.createMany({ data: [1, 2, 3, 4, 5].map((dayOfWeek) => ({ organizationId: organization.id, membershipId: target.id, dayOfWeek, startMinute: 540, endMinute: 1020 })) })
    }
  })
  revalidatePath("/dashboard/settings/telecallers")
  revalidatePath("/dashboard/conversations/meetings/availability")
  return { ok: true }
}

export async function saveMeetingAvailability(input: unknown): Promise<ActionResult> {
  const { organization, membership, user } = await requireOrg()
  if (!membership.canHostMeetings || !user.active) {
    return { ok: false, message: "Meeting hosting is not enabled for your account" }
  }
  const parsed = meetingAvailabilitySchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid availability" }
  const error = validateAvailability(parsed.data)
  if (error) return { ok: false, message: error }

  await prisma.$transaction(async (tx) => {
    await tx.membership.update({ where: { id: membership.id }, data: { meetingTimezone: parsed.data.timezone } })
    await tx.meetingAvailability.deleteMany({ where: { membershipId: membership.id, organizationId: organization.id } })
    await tx.meetingDateException.deleteMany({ where: { membershipId: membership.id, organizationId: organization.id } })
    if (parsed.data.windows.length) await tx.meetingAvailability.createMany({ data: parsed.data.windows.map((window) => ({ ...window, membershipId: membership.id, organizationId: organization.id })) })
    if (parsed.data.exceptions.length) await tx.meetingDateException.createMany({ data: parsed.data.exceptions.map((exception) => ({ ...exception, membershipId: membership.id, organizationId: organization.id })) })
  })
  revalidatePath("/dashboard/conversations/meetings/availability")
  return { ok: true }
}
