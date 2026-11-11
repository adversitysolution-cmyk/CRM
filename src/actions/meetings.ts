"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { stageAllows } from "@/lib/stage"
import { entitlementsOf } from "@/lib/plan-service"
import type { ActionResult } from "@/actions/auth"
import { isSafeExternalHttpUrl } from "@/lib/request-security"
import { leadBookingUrl } from "@/lib/meeting-lead-link"
import { sendMail } from "@/lib/mailer"
import { escapeHtml } from "@/lib/html"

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
  if (!stageAllows(lead.pipelineStage, "MEETING", entitlementsOf(organization))) {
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

export async function setMeetingStatus(meetingId: string, status: "COMPLETED" | "CANCELLED"): Promise<ActionResult<{ emailSent: boolean }>> {
  const { organization, user, membership } = await requireOrg()

  const meeting = await prisma.meeting.findFirst({
    where: { id: meetingId, organizationId: organization.id },
    include: { booking: { include: { meetingType: { select: { name: true } } } } },
  })
  if (!meeting) return { ok: false, message: "Meeting not found" }

  const lead = await getOwnedLead(organization.id, meeting.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Not authorized" }

  // A meeting the lead booked through a link has a booking behind it. Keep the two in step, so a cancelled meeting
  // really disappears from the calendar and frees the slot.
  const booking = meeting.booking
  await prisma.$transaction(async (tx) => {
    await tx.meeting.update({ where: { id: meeting.id }, data: { status } })
    if (booking && booking.status === "CONFIRMED") {
      await tx.meetingBooking.update({ where: { id: booking.id }, data: { status } })
    }
  })

  let emailSent = false
  if (status === "CANCELLED" && booking && booking.status === "CONFIRMED" && booking.startsAt > new Date()) {
    const sent = await sendMail({
      to: booking.guestEmail,
      subject: `${booking.meetingType.name} cancelled`,
      text: `Hi ${booking.guestName},\n\nYour ${booking.meetingType.name} with ${organization.name} has been cancelled. Please contact them if you would like to arrange another time.\n\n— ${organization.name}`,
      html: `<p>Hi ${escapeHtml(booking.guestName)},</p><p>Your <strong>${escapeHtml(booking.meetingType.name)}</strong> with ${escapeHtml(organization.name)} has been cancelled. Please contact them if you would like to arrange another time.</p>`,
    })
    emailSent = sent.ok
  }

  revalidatePath(`/dashboard/calls/${meeting.leadId}`)
  revalidatePath("/dashboard/conversations/meetings")
  revalidatePath("/dashboard/conversations/meetings/planned")
  revalidatePath("/dashboard/conversations/meetings/calendar")
  revalidatePath("/dashboard")
  return { ok: true, data: { emailSent } }
}

/**
 * Makes a booking link for one lead, and optionally emails it to them. Meetings are for people already in
 * the CRM, so the link is tied to the lead: when they book, the meeting lands on this lead and no new lead
 * is created, even if they type a different email address.
 */
export async function sendMeetingLink(input: { leadId: string; meetingTypeId: string; email: boolean }): Promise<ActionResult<{ url: string; emailed: boolean }>> {
  const { organization, user, membership } = await requireOrg()
  const lead = await getOwnedLead(organization.id, input.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Lead not found or not assigned to you" }
  const manager = membership.role === "OWNER" || membership.role === "ADMIN"
  const type = await prisma.meetingType.findFirst({
    where: {
      id: input.meetingTypeId,
      organizationId: organization.id,
      isActive: true,
      ...(manager ? {} : { hostId: user.id }),
    },
    select: { id: true, slug: true, name: true, durationMinutes: true, host: { select: { name: true } } },
  })
  if (!type) return { ok: false, message: "Choose one of your active meeting types" }
  const configured = process.env.APP_URL
  const origin = configured && /^https?:\/\//.test(configured) ? configured : ""
  if (!origin) return { ok: false, message: "The app address is not configured" }
  const url = leadBookingUrl(origin, organization.id, type.slug, lead.id)
  if (!input.email) return { ok: true, data: { url, emailed: false } }
  if (!lead.email) return { ok: false, message: "This lead has no email on file. Copy the link instead." }
  // A lead's name is sometimes just their email address; greet them as "Hi," in that case.
  const usableName = lead.name && !lead.name.includes("@") ? lead.name.split(/\s+/)[0] : null
  const greeting = usableName ? `Hi ${usableName},` : "Hi,"
  const subject = `${type.host.name} would like to meet: pick a time`
  const text = `${greeting}\n\n${type.host.name} from ${organization.name} would like to meet with you for ${type.durationMinutes} minutes.\n\nChoose a time that suits you:\n${url}\n\nThe link shows only the times that are free. You will get a confirmation by email once you book.\n\n— ${organization.name}`
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;color:#1F2937;line-height:1.6"><p>${escapeHtml(greeting)}</p><p><strong>${escapeHtml(type.host.name)}</strong> from ${escapeHtml(organization.name)} would like to meet with you for ${type.durationMinutes} minutes.</p><p style="margin:24px 0"><a href="${escapeHtml(url)}" style="display:inline-block;background-color:#1D1DB8;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 28px;border-radius:999px">Choose a time</a></p><p style="font-size:13px;color:#6B7280">The page shows only the times that are free. You will get a confirmation by email once you book.</p><p style="font-size:12px;color:#9CA3AF">If the button does not work, copy this link into your browser:<br>${escapeHtml(url)}</p><p>— ${escapeHtml(organization.name)}</p></div>`
  const sent = await sendMail({ to: lead.email, subject, text, html, replyTo: user.email })
  if (!sent.ok) console.error(JSON.stringify({ event: "meeting_link_email_failed", leadId: lead.id, reason: sent.message }))
  await prisma.leadMessage.create({
    data: {
      leadId: lead.id,
      organizationId: organization.id,
      sentById: user.id,
      channel: "EMAIL",
      status: sent.ok ? "SENT" : "QUEUED",
      subject,
      body: text,
      providerError: sent.ok ? null : sent.message,
    },
  })
  revalidatePath(`/dashboard/calls/${lead.id}`)
  if (!sent.ok) return { ok: false, message: "The email could not be sent. Copy the link and send it yourself." }
  return { ok: true, data: { url, emailed: true } }
}
