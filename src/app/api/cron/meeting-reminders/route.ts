import { prisma } from "@/lib/db";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { sendMail } from "@/lib/mailer";
import { formatInZone } from "@/lib/timezone";
import { escapeHtml } from "@/lib/html";
import { reminderWindow } from "@/lib/meeting-reminder-window";

export const dynamic = "force-dynamic";

type ReminderKind = "24h" | "1h";

async function deliver(kind: ReminderKind, now: Date) {
  const startWindow = reminderWindow(kind, now);
  const claimField =
    kind === "24h" ? "reminder24hClaimedAt" : "reminder1hClaimedAt";
  const sentField = kind === "24h" ? "reminder24hSentAt" : "reminder1hSentAt";
  const staleClaim = new Date(now.getTime() - 15 * 60000);
  const candidates = await prisma.meetingBooking.findMany({
    where: {
      status: "CONFIRMED",
      startsAt: startWindow,
      [sentField]: null,
      OR: [{ [claimField]: null }, { [claimField]: { lt: staleClaim } }],
    },
    include: {
      meetingType: {
        select: { name: true, locationType: true, locationDetails: true },
      },
      host: { select: { name: true } },
      organization: { select: { name: true } },
    },
    orderBy: { startsAt: "asc" },
    take: 100,
  });
  let sent = 0;
  let failed = 0;
  for (const booking of candidates) {
    const claim = await prisma.meetingBooking.updateMany({
      where: {
        id: booking.id,
        status: "CONFIRMED",
        startsAt: booking.startsAt,
        [sentField]: null,
        OR: [{ [claimField]: null }, { [claimField]: { lt: staleClaim } }],
      },
      data: { [claimField]: now },
    });
    if (!claim.count) continue;
    if (kind === "1h") {
      const dedupeKey = `meeting-starting:${booking.id}:${booking.startsAt.toISOString()}`;
      await prisma.notification.upsert({
        where: { dedupeKey },
        create: {
          recipientId: booking.hostId,
          organizationId: booking.organizationId,
          type: "MEETING_STARTING",
          priority: "IMPORTANT",
          title: "Meeting starting soon",
          body: `${booking.meetingType.name} with ${booking.guestName} starts soon.`,
          href: "/dashboard/conversations/meetings/calendar",
          dedupeKey,
        },
        update: {},
      });
    }
    const membership = await prisma.membership.findFirst({
      where: { organizationId: booking.organizationId, userId: booking.hostId },
      select: { meetingTimezone: true },
    });
    const timezone = membership?.meetingTimezone ?? "UTC";
    const when = `${formatInZone(booking.startsAt, timezone)} (${timezone})`;
    const locationType =
      booking.locationType ?? booking.meetingType.locationType;
    const locationDetails =
      booking.locationDetails ?? booking.meetingType.locationDetails;
    const location =
      locationType === "VIDEO"
        ? "Use the Join video link in your booking confirmation email."
        : locationType === "EXTERNAL_LINK"
          ? `Join link: ${locationDetails}`
          : locationType === "IN_PERSON"
            ? `Location: ${locationDetails}`
            : "The host will call you.";
    const origin = process.env.APP_URL?.replace(/\/$/, "");
    const manageHint = origin
      ? `\nIf you need to change this booking, use the management link in your confirmation email.`
      : "";
    const result = await sendMail({
      to: booking.guestEmail,
      subject: `Reminder: ${booking.meetingType.name} is coming up`,
      text: `Hi ${booking.guestName},\n\nYour ${booking.meetingType.name} with ${booking.host.name} at ${booking.organization.name} is scheduled for ${when}.\n${location}${manageHint}\n\n— LeadHub`,
      html: `<p>Hi ${escapeHtml(booking.guestName)},</p><p>Your <strong>${escapeHtml(booking.meetingType.name)}</strong> with ${escapeHtml(booking.host.name)} at ${escapeHtml(booking.organization.name)} is scheduled for <strong>${escapeHtml(when)}</strong>.</p><p>${escapeHtml(location)}</p>`,
    });
    if (result.ok) {
      await prisma.meetingBooking.updateMany({
        where: {
          id: booking.id,
          [claimField]: now,
          status: "CONFIRMED",
          startsAt: booking.startsAt,
        },
        data: { [sentField]: new Date(), [claimField]: null },
      });
      sent++;
    } else {
      failed++;
    }
  }
  return { sent, failed };
}

async function deliverTenMinuteReminders(now: Date) {
  const claimField = "reminder10mClaimedAt";
  const staleClaim = new Date(now.getTime() - 15 * 60000);
  const candidates = await prisma.meetingBooking.findMany({
    where: {
      status: "CONFIRMED",
      startsAt: reminderWindow("10m", now),
      reminder10mSentAt: null,
      OR: [{ reminder10mClaimedAt: null }, { reminder10mClaimedAt: { lt: staleClaim } }],
    },
    include: {
      meetingType: { select: { name: true } },
      host: { select: { name: true, email: true } },
      organization: { select: { name: true } },
    },
    orderBy: { startsAt: "asc" },
    take: 100,
  });
  let sent = 0;
  let failed = 0;
  for (const booking of candidates) {
    const claim = await prisma.meetingBooking.updateMany({
      where: {
        id: booking.id,
        status: "CONFIRMED",
        startsAt: booking.startsAt,
        reminder10mSentAt: null,
        OR: [{ reminder10mClaimedAt: null }, { reminder10mClaimedAt: { lt: staleClaim } }],
      },
      data: { [claimField]: now },
    });
    if (!claim.count) continue;

    const membership = await prisma.membership.findFirst({
      where: { organizationId: booking.organizationId, userId: booking.hostId },
      select: { meetingTimezone: true },
    });
    const timezone = membership?.meetingTimezone ?? "UTC";
    const when = `${formatInZone(booking.startsAt, timezone)} (${timezone})`;
    const origin = process.env.APP_URL?.replace(/\/$/, "");
    const hostLink = origin && booking.locationType === "VIDEO"
      ? `${origin}/meet/host/${booking.id}`
      : `${origin ?? ""}/dashboard/conversations/meetings/calendar`;
    const dedupeKey = `meeting-starting-10m:${booking.id}:${booking.startsAt.toISOString()}`;
    await prisma.notification.upsert({
      where: { dedupeKey },
      create: {
        recipientId: booking.hostId,
        organizationId: booking.organizationId,
        type: "MEETING_STARTING",
        priority: "IMPORTANT",
        title: "Meeting in 10 minutes",
        body: `${booking.meetingType.name} with ${booking.guestName} starts in 10 minutes.`,
        href: "/dashboard/conversations/meetings/calendar",
        dedupeKey,
      },
      update: {},
    });

    let guestSent = Boolean(booking.reminder10mGuestSentAt);
    let hostSent = Boolean(booking.reminder10mHostSentAt);
    if (!guestSent) {
      const result = await sendMail({
        to: booking.guestEmail,
        subject: `Your ${booking.meetingType.name} starts in 10 minutes`,
        text: `Hi ${booking.guestName},\n\nYour meeting with ${booking.host.name} at ${booking.organization.name} starts at ${when}. Use the joining link in your confirmation email.\n\n— LeadHub`,
        html: `<p>Hi ${escapeHtml(booking.guestName)},</p><p>Your meeting with ${escapeHtml(booking.host.name)} at ${escapeHtml(booking.organization.name)} starts at <strong>${escapeHtml(when)}</strong>. Use the joining link in your confirmation email.</p>`,
      });
      guestSent = result.ok;
      if (guestSent) await prisma.meetingBooking.updateMany({
        where: { id: booking.id, status: "CONFIRMED", startsAt: booking.startsAt, reminder10mClaimedAt: now },
        data: { reminder10mGuestSentAt: new Date() },
      });
    }
    if (!hostSent) {
      const result = await sendMail({
        to: booking.host.email,
        subject: `${booking.meetingType.name} starts in 10 minutes`,
        text: `Hi ${booking.host.name},\n\nYour meeting with ${booking.guestName} starts at ${when}. Join as host: ${hostLink}\n\n— LeadHub`,
        html: `<p>Hi ${escapeHtml(booking.host.name)},</p><p>Your meeting with ${escapeHtml(booking.guestName)} starts at <strong>${escapeHtml(when)}</strong>.</p><p><a href="${escapeHtml(hostLink)}">Join as host</a></p>`,
      });
      hostSent = result.ok;
      if (hostSent) await prisma.meetingBooking.updateMany({
        where: { id: booking.id, status: "CONFIRMED", startsAt: booking.startsAt, reminder10mClaimedAt: now },
        data: { reminder10mHostSentAt: new Date() },
      });
    }
    await prisma.meetingBooking.updateMany({
      where: { id: booking.id, status: "CONFIRMED", startsAt: booking.startsAt, reminder10mClaimedAt: now },
      data: {
        reminder10mClaimedAt: null,
        ...(guestSent && hostSent ? { reminder10mSentAt: new Date() } : {}),
      },
    });
    if (guestSent && hostSent) sent++;
    else failed++;
  }
  return { sent, failed };
}

export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request))
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const now = new Date();
  const oneDay = await deliver("24h", now);
  const oneHour = await deliver("1h", now);
  const tenMinutes = await deliverTenMinuteReminders(now);
  return Response.json({ ok: true, oneDay, oneHour, tenMinutes });
}
