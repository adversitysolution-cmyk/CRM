"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { stageAllows } from "@/lib/stage"
import type { ActionResult } from "@/actions/auth"
import { isSafeExternalHttpUrl } from "@/lib/request-security"

/** Same "who may work this lead" rule as logCall/sendEmailToLead. */
async function getOwnedLead(organizationId: string, leadId: string, userId: string, role: string) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId },
    include: { pipelineStage: true },
  })
  if (!lead) return null
  const canManageAll = role === "OWNER" || role === "ADMIN"
  if (!canManageAll && lead.assignedToId !== userId) return null
  return lead
}

const createMeetingSchema = z.object({
  leadId: z.string().min(1),
  scheduledAt: z.string().min(1, "Choose a date and time"),
  link: z.string().trim().max(500).refine(
    (value) => !value || isSafeExternalHttpUrl(value),
    "Meeting link must be an http or https URL",
  ).optional(),
  notes: z.string().trim().max(2000).optional(),
})

export async function createMeeting(input: z.input<typeof createMeetingSchema>): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()

  const parsed = createMeetingSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid meeting" }

  const lead = await getOwnedLead(organization.id, parsed.data.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Lead not found or not assigned to you" }
  if (!stageAllows(lead.pipelineStage, "MEETING", organization.plan)) {
    return { ok: false, message: "Meetings aren't enabled for this lead's current stage" }
  }

  const scheduledAt = new Date(parsed.data.scheduledAt)
  if (Number.isNaN(scheduledAt.getTime())) return { ok: false, message: "Invalid date/time" }

  await prisma.meeting.create({
    data: {
      organizationId: organization.id,
      leadId: lead.id,
      scheduledAt,
      link: parsed.data.link || null,
      notes: parsed.data.notes || null,
      createdById: user.id,
    },
  })

  revalidatePath(`/dashboard/calls/${lead.id}`)
  return { ok: true }
}

export async function setMeetingStatus(meetingId: string, status: "COMPLETED" | "CANCELLED"): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()

  const meeting = await prisma.meeting.findFirst({ where: { id: meetingId, organizationId: organization.id } })
  if (!meeting) return { ok: false, message: "Meeting not found" }

  const lead = await getOwnedLead(organization.id, meeting.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Not authorized" }

  await prisma.meeting.update({ where: { id: meeting.id }, data: { status } })

  revalidatePath(`/dashboard/calls/${meeting.leadId}`)
  return { ok: true }
}
