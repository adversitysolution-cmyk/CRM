"use server";

import { requireOrg } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canJoinJitsiBooking } from "@/lib/jitsi";

export async function markMeetingHostPresent(bookingId: string) {
  const { organization, membership, user } = await requireOrg();
  if (!membership.canHostMeetings || !user.active)
    return;
  const booking = await prisma.meetingBooking.findFirst({
    where: { id: bookingId, organizationId: organization.id, hostId: user.id },
    select: { id: true, status: true, startsAt: true, endsAt: true, locationType: true },
  });
  if (!booking || booking.locationType !== "VIDEO" || !canJoinJitsiBooking(booking))
    return;
  await prisma.meetingBooking.update({ where: { id: booking.id }, data: { hostPresentAt: new Date() } });
}

export async function getWaitingMeetingGuest(bookingId: string) {
  const { organization, membership, user } = await requireOrg();
  if (!membership.canHostMeetings || !user.active)
    return null;
  const booking = await prisma.meetingBooking.findFirst({
    where: { id: bookingId, organizationId: organization.id, hostId: user.id },
    select: { status: true, startsAt: true, endsAt: true, guestName: true, guestWaitingAt: true, guestAdmittedAt: true },
  });
  if (!booking || !canJoinJitsiBooking(booking) || booking.guestAdmittedAt ||
      !booking.guestWaitingAt || booking.guestWaitingAt.getTime() < Date.now() - 15_000)
    return null;
  return { name: booking.guestName };
}

export async function admitMeetingGuest(bookingId: string) {
  const { organization, membership, user } = await requireOrg();
  if (!membership.canHostMeetings || !user.active)
    return { ok: false, message: "Not authorized" };
  const booking = await prisma.meetingBooking.findFirst({
    where: { id: bookingId, organizationId: organization.id, hostId: user.id },
    select: { id: true, status: true, startsAt: true, endsAt: true, guestWaitingAt: true, guestAdmittedAt: true },
  });
  if (!booking || !canJoinJitsiBooking(booking) || !booking.guestWaitingAt ||
      booking.guestWaitingAt.getTime() < Date.now() - 15_000 || booking.guestAdmittedAt)
    return { ok: false, message: "Guest is not waiting" };
  await prisma.meetingBooking.updateMany({
    where: { id: booking.id, status: "CONFIRMED", guestAdmittedAt: null },
    data: { guestAdmittedAt: new Date() },
  });
  return { ok: true };
}
