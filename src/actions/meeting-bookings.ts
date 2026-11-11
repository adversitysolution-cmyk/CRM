"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { sendMail } from "@/lib/mailer";
import { escapeHtml } from "@/lib/html";
import type { ActionResult } from "@/actions/auth";

export async function cancelHostedBooking(
  id: string,
): Promise<ActionResult<{ emailSent: boolean }>> {
  const { organization, membership, user } = await requireOrg();
  if (
    !membership.canHostMeetings ||
    !user.active
  )
    return {
      ok: false,
      message: "Meeting hosting is not enabled for your account",
    };
  const booking = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Membership" WHERE id = ${membership.id} FOR UPDATE`;
    const current = await tx.meetingBooking.findFirst({
      where: { id, organizationId: organization.id, hostId: user.id },
      include: { meetingType: { select: { name: true } } },
    });
    if (!current || current.status !== "CONFIRMED")
      return null;
    const isUpcoming = current.startsAt > new Date();
    await tx.meetingBooking.update({
      where: { id: current.id },
      data: { status: "CANCELLED" },
    });
    if (current.meetingId)
      await tx.meeting.update({
        where: { id: current.meetingId },
        data: { status: "CANCELLED" },
      });
    return {
      email: current.guestEmail,
      name: current.guestName,
      meetingName: current.meetingType.name,
      isUpcoming,
    };
  });
  if (!booking)
    return { ok: false, message: "This booking can no longer be canceled" };
  const sent = booking.isUpcoming ? await sendMail({
    to: booking.email,
    subject: `${booking.meetingName} canceled`,
    text: `Hi ${booking.name},\n\nYour ${booking.meetingName} with ${organization.name} has been canceled by the host. Please contact them if you would like to arrange another time.\n\n— LeadHub`,
    html: `<p>Hi ${escapeHtml(booking.name)},</p><p>Your <strong>${escapeHtml(booking.meetingName)}</strong> with ${escapeHtml(organization.name)} has been canceled by the host. Please contact them if you would like to arrange another time.</p>`,
  }) : { ok: true };
  revalidatePath("/dashboard/conversations/meetings");
  revalidatePath("/dashboard/conversations/meetings/planned");
  revalidatePath("/dashboard/conversations/meetings/calendar");
  return { ok: true, data: { emailSent: booking.isUpcoming && sent.ok } };
}
