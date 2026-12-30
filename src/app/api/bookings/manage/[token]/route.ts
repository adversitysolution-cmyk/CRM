import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { loadMeetingSlots, isValidLocalDate } from "@/lib/meeting-slots";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import {
  hasTrustedMutationOrigin,
  readRequestText,
  PayloadTooLargeError,
} from "@/lib/request-security";
import { formatInZone } from "@/lib/timezone";
import { sendMail } from "@/lib/mailer";
import { escapeHtml } from "@/lib/html";
import { hashMeetingManagementToken } from "@/lib/meeting-management-token";
import { getJitsiConfig, newJitsiRoomName } from "@/lib/jitsi";

const mutationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({
    action: z.literal("reschedule"),
    date: z.string(),
    startsAt: z.string().datetime({ offset: true }),
  }),
]);

function response(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const hash = hashMeetingManagementToken(token);
  if (!hash) return response({ message: "Booking not found" }, 404);
  const booking = await prisma.meetingBooking.findUnique({
    where: { cancellationTokenHash: hash },
    include: { meetingType: true },
  });
  if (!booking) return response({ message: "Booking not found" }, 404);
  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isValidLocalDate(date))
    return response({ message: "Choose a valid date" }, 400);
  if (
    booking.status !== "CONFIRMED" ||
    booking.startsAt <= new Date() ||
    !booking.meetingType.isActive
  )
    return response({ slots: [] });
  const host = await prisma.membership.findFirst({
    where: {
      organizationId: booking.organizationId,
      userId: booking.hostId,
      canHostMeetings: true,
      user: { active: true },
    },
    select: { id: true, meetingTimezone: true },
  });
  if (!host) return response({ slots: [] });
  const slots = await prisma.$transaction((tx) =>
    loadMeetingSlots(
      tx,
      booking.meetingType,
      host.id,
      host.meetingTimezone,
      date,
      new Date(),
      booking.id,
    ),
  );
  return response({ slots, timezone: host.meetingTimezone });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const hash = hashMeetingManagementToken(token);
  if (!hash) return response({ message: "Booking not found" }, 404);
  if (!hasTrustedMutationOrigin(request, process.env.APP_URL))
    return response({ message: "Invalid request" }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return response({ message: "Invalid request" }, 415);
  const limited = await rateLimit(
    `meeting-manage:${hash}:${getClientIp(request)}`,
    20,
    60 * 60 * 1000,
  );
  if (!limited.allowed)
    return response({ message: "Too many attempts. Try again later." }, 429);
  let input: z.infer<typeof mutationSchema>;
  try {
    input = mutationSchema.parse(
      JSON.parse(await readRequestText(request, 4000)),
    );
  } catch (error) {
    return response(
      {
        message:
          error instanceof PayloadTooLargeError
            ? "Request too large"
            : "Check your request",
      },
      error instanceof PayloadTooLargeError ? 413 : 400,
    );
  }
  if (input.action === "reschedule" && !isValidLocalDate(input.date))
    return response({ message: "Choose a valid date" }, 400);

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const initial = await tx.meetingBooking.findUnique({
          where: { cancellationTokenHash: hash },
          select: { id: true, hostId: true, organizationId: true },
        });
        if (!initial)
          return {
            ok: false,
            status: 404,
            message: "Booking not found",
          } as const;
        const host = await tx.membership.findFirst({
          where: {
            organizationId: initial.organizationId,
            userId: initial.hostId,
          },
          select: { id: true, meetingTimezone: true, canHostMeetings: true },
        });
        if (!host)
          return {
            ok: false,
            status: 404,
            message: "Booking not found",
          } as const;
        await tx.$queryRaw`SELECT id FROM "Membership" WHERE id = ${host.id} FOR UPDATE`;
        const booking = await tx.meetingBooking.findUnique({
          where: { id: initial.id },
          include: {
            meetingType: {
              include: {
                organization: { select: { name: true } },
                host: { select: { active: true } },
              },
            },
          },
        });
        if (
          !booking ||
          booking.status !== "CONFIRMED" ||
          booking.startsAt <= new Date()
        )
          return {
            ok: false,
            status: 409,
            message: "This booking can no longer be changed",
          } as const;
        if (input.action === "cancel") {
          await tx.meetingBooking.update({
            where: { id: booking.id },
            data: { status: "CANCELLED" },
          });
          if (booking.meetingId)
            await tx.meeting.update({
              where: { id: booking.meetingId },
              data: { status: "CANCELLED" },
            });
          await tx.notification.create({
            data: {
              recipientId: booking.hostId,
              organizationId: booking.organizationId,
              type: "MEETING_CANCELLED",
              title: "Meeting canceled",
              body: `${booking.guestName} canceled ${booking.meetingType.name}.`,
              href: "/dashboard/conversations/meetings/calendar",
              dedupeKey: `meeting-cancelled:${booking.id}`,
            },
          });
          return {
            ok: true,
            action: "cancel" as const,
            email: booking.guestEmail,
            name: booking.guestName,
            typeName: booking.meetingType.name,
            organizationName: booking.meetingType.organization.name,
          };
        }
        const type = booking.meetingType;
        if (
          !type.isActive ||
          ((type.locationType === "VIDEO" ||
            booking.locationType === "VIDEO") &&
            !getJitsiConfig()) ||
          !host.canHostMeetings ||
          !type.host.active
        )
          return {
            ok: false,
            status: 409,
            message: "This meeting is no longer available for rescheduling",
          } as const;
        const slots = await loadMeetingSlots(
          tx,
          type,
          host.id,
          host.meetingTimezone,
          input.date,
          new Date(),
          booking.id,
        );
        const slot = slots.find(
          (candidate) => candidate.startsAt === input.startsAt,
        );
        if (!slot)
          return {
            ok: false,
            status: 409,
            message: "That time is no longer available",
          } as const;
        await tx.meetingBooking.update({
          where: { id: booking.id },
          data: {
            startsAt: new Date(slot.startsAt),
            endsAt: new Date(slot.endsAt),
            // Move rescheduled calls to a new room so old links and JWTs do not
            // reach the new appointment.
            ...(booking.locationType === "VIDEO"
              ? { locationDetails: newJitsiRoomName() }
              : {}),
            reminder24hClaimedAt: null,
            reminder24hSentAt: null,
            reminder1hClaimedAt: null,
            reminder1hSentAt: null,
            reminder10mClaimedAt: null,
            reminder10mGuestSentAt: null,
            reminder10mHostSentAt: null,
            reminder10mSentAt: null,
            hostPresentAt: null,
            guestWaitingAt: null,
            guestAdmittedAt: null,
          },
        });
        if (booking.meetingId)
          await tx.meeting.update({
            where: { id: booking.meetingId },
            data: { scheduledAt: new Date(slot.startsAt) },
          });
        await tx.notification.create({
          data: {
            recipientId: booking.hostId,
            organizationId: booking.organizationId,
            type: "MEETING_RESCHEDULED",
            title: "Meeting rescheduled",
            body: `${booking.guestName} moved ${type.name} to ${formatInZone(new Date(slot.startsAt), host.meetingTimezone)}.`,
            href: "/dashboard/conversations/meetings/calendar",
          },
        });
        return {
          ok: true,
          action: "reschedule" as const,
          email: booking.guestEmail,
          name: booking.guestName,
          typeName: type.name,
          organizationName: type.organization.name,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          timezone: host.meetingTimezone,
          locationType: booking.locationType ?? type.locationType,
          locationDetails: booking.locationDetails ?? type.locationDetails,
        };
      },
      {
        timeout: 15000,
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      },
    );
    if (!result.ok) return response({ message: result.message }, result.status);
    const appUrl =
      process.env.APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;
    const managementUrl = `${appUrl}/book/manage/${token}`;
    const details =
      result.action === "cancel"
        ? "has been canceled"
        : `has been moved to ${formatInZone(new Date(result.startsAt), result.timezone)} (${result.timezone})`;
    const location =
      result.action === "reschedule"
        ? result.locationType === "VIDEO"
          ? `Join video from 15 minutes before the meeting: ${managementUrl}/join`
          : result.locationType === "EXTERNAL_LINK"
            ? `Join link: ${result.locationDetails}`
            : result.locationType === "IN_PERSON"
              ? `Location: ${result.locationDetails}`
              : "The host will call you."
        : "";
    const sent = await sendMail({
      to: result.email,
      subject: `${result.typeName} ${result.action === "cancel" ? "canceled" : "rescheduled"}`,
      text: `Hi ${result.name},\n\nYour ${result.typeName} with ${result.organizationName} ${details}.\n${location}\n\nManage your booking: ${managementUrl}\n\n— LeadHub`,
      html: `<p>Hi ${escapeHtml(result.name)},</p><p>Your <strong>${escapeHtml(result.typeName)}</strong> with ${escapeHtml(result.organizationName)} ${escapeHtml(details)}.</p>${location ? `<p>${escapeHtml(location)}</p>` : ""}<p><a href="${escapeHtml(managementUrl)}">View booking</a></p>`,
    });
    return response({
      ok: true,
      action: result.action,
      startsAt: result.action === "reschedule" ? result.startsAt : null,
      endsAt: result.action === "reschedule" ? result.endsAt : null,
      emailSent: sent.ok,
    });
  } catch (error) {
    console.error("meeting_management_failed", error);
    return response(
      { message: "Could not update the booking. Please try again." },
      500,
    );
  }
}
