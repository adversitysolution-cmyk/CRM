import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { meetingQuestionSchema } from "@/lib/meeting-type-definition";
import { isValidLocalDate, loadMeetingSlots } from "@/lib/meeting-slots";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import {
  hasTrustedMutationOrigin,
  PayloadTooLargeError,
  readRequestText,
} from "@/lib/request-security";
import { sendMail } from "@/lib/mailer";
import { verifyLeadMeetingToken } from "@/lib/meeting-lead-link";
import { escapeHtml } from "@/lib/html";
import { formatInZone } from "@/lib/timezone";
import { verifyFormTurnstile } from "@/lib/form-spam-protection";
import { getJitsiConfig, newJitsiRoomName } from "@/lib/jitsi";
import {
  hashMeetingManagementToken,
  newMeetingManagementToken,
} from "@/lib/meeting-management-token";

const bodySchema = z.object({
  date: z.string(),
  startsAt: z.string().datetime({ offset: true }),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(25).optional(),
  answers: z.record(z.string(), z.string()).default({}),
  privacyAccepted: z.literal(true),
  website: z.string().max(200).optional(),
  /** Present when the person opened a booking link that a team member sent them from a lead. */
  leadToken: z.string().max(120).optional(),
  turnstileToken: z.string().max(2048).optional(),
});

function reply(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ organizationId: string; slug: string }> },
) {
  const { organizationId, slug } = await params;
  if (!hasTrustedMutationOrigin(request, process.env.APP_URL))
    return reply({ ok: false, message: "Invalid request" }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply({ ok: false, message: "Invalid request" }, 415);
  const clientIp = getClientIp(request);
  const limited = await rateLimit(
    `meeting-book:${organizationId}:${clientIp}`,
    clientIp === "unknown" ? 100 : 12,
    60 * 60 * 1000,
  );
  if (!limited.allowed)
    return reply(
      { ok: false, message: "Too many booking attempts. Try again later." },
      429,
    );
  let raw: unknown;
  try {
    raw = JSON.parse(await readRequestText(request, 20_000));
  } catch (error) {
    return reply(
      {
        ok: false,
        message:
          error instanceof PayloadTooLargeError
            ? "The request is too large"
            : "Check your details",
      },
      error instanceof PayloadTooLargeError ? 413 : 400,
    );
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success || !isValidLocalDate(parsed.data.date))
    return reply(
      { ok: false, message: "Check your details and try again" },
      400,
    );
  if (parsed.data.website) return reply({ ok: true }, 200);
  if (
    process.env.TURNSTILE_SECRET_KEY &&
    !(await verifyFormTurnstile(parsed.data.turnstileToken, "meeting_booking"))
  )
    return reply(
      { ok: false, message: "Complete the spam check and try again" },
      400,
    );
  if (parsed.data.phone && !/^\+?[0-9\s().-]{7,25}$/.test(parsed.data.phone))
    return reply({ ok: false, message: "Enter a valid phone number" }, 400);
  const input = parsed.data;
  const managementToken = newMeetingManagementToken();
  const managementTokenHash = hashMeetingManagementToken(managementToken)!;
  const start = new Date(input.startsAt);
  if (Number.isNaN(start.getTime()))
    return reply({ ok: false, message: "Choose a valid time" }, 400);

  try {
    const booked = await prisma.$transaction(
      async (tx) => {
        const currentType = await tx.meetingType.findFirst({
          where: { organizationId, slug, isActive: true },
          select: { id: true, hostId: true },
        });
        if (!currentType)
          return {
            ok: false,
            error: "This meeting is no longer available",
            status: 404,
          } as const;
        const host = await tx.membership.findFirst({
          where: {
            organizationId,
            userId: currentType.hostId,
            user: { active: true },
            canHostMeetings: true,
          },
          select: { id: true, userId: true, meetingTimezone: true },
        });
        if (!host)
          return {
            ok: false,
            error: "This meeting is no longer available",
            status: 404,
          } as const;
        // Lock the host's schedule before checking availability and writing the booking.
        await tx.$queryRaw`SELECT id FROM "Membership" WHERE id = ${host.id} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM "MeetingType" WHERE id = ${currentType.id} FOR SHARE`;
        const type = await tx.meetingType.findFirst({
          where: { organizationId, slug, hostId: host.userId, isActive: true },
          include: {
            organization: { select: { name: true, subscriptionStatus: true } },
          },
        });
        if (
          !type ||
          type.organization.subscriptionStatus === "SUSPENDED" ||
          (type.locationType === "VIDEO" && !getJitsiConfig())
        )
          return {
            ok: false,
            error: "This meeting is no longer available",
            status: 404,
          } as const;
        const questions = z
          .array(meetingQuestionSchema)
          .max(10)
          .safeParse(type.questions);
        if (!questions.success)
          return {
            ok: false,
            error: "This meeting is temporarily unavailable",
            status: 503,
          } as const;
        const questionIds = new Set(
          questions.data.map((question) => question.id),
        );
        if (Object.keys(input.answers).some((id) => !questionIds.has(id)))
          return {
            ok: false,
            error: "The questions have changed. Refresh and try again.",
            status: 400,
          } as const;
        for (const question of questions.data) {
          const answer = input.answers[question.id]?.trim() ?? "";
          if (question.required && !answer)
            return {
              ok: false,
              error: `Answer ${question.label}`,
              status: 400,
            } as const;
          if (answer.length > (question.type === "TEXTAREA" ? 2000 : 250))
            return {
              ok: false,
              error: `${question.label} is too long`,
              status: 400,
            } as const;
          if (
            question.type === "SELECT" &&
            answer &&
            !question.options.includes(answer)
          )
            return {
              ok: false,
              error: `Choose a valid ${question.label}`,
              status: 400,
            } as const;
        }
        const slots = await loadMeetingSlots(
          tx,
          type,
          host.id,
          host.meetingTimezone,
          input.date,
        );
        const slot = slots.find(
          (slot) => slot.startsAt === start.toISOString(),
        );
        if (!slot)
          return {
            ok: false,
            error: "That time was just taken. Choose another slot.",
            status: 409,
          } as const;
        const normalizedEmail = input.email.toLowerCase();
        // A booking is never a new lead. It attaches to the lead whose link was used, or failing that
        // to the lead with this email address; a stranger simply books a slot and stays a guest.
        const linkedLeadId = verifyLeadMeetingToken(input.leadToken);
        const lead = linkedLeadId
          ? await tx.lead.findFirst({
              where: { id: linkedLeadId, organizationId },
              select: { id: true },
            })
          : await tx.lead.findFirst({
              where: {
                organizationId,
                email: { equals: normalizedEmail, mode: "insensitive" },
              },
              select: { id: true },
              orderBy: { receivedAt: "desc" },
            });
        const meeting = lead
          ? await tx.meeting.create({
              data: {
                organizationId,
                leadId: lead.id,
                scheduledAt: new Date(slot.startsAt),
                link:
                  type.locationType === "EXTERNAL_LINK"
                    ? type.locationDetails
                    : null,
                notes: `Booked through ${type.name}`,
                createdById: type.hostId,
              },
              select: { id: true },
            })
          : null;
        const roomName =
          type.locationType === "VIDEO" ? newJitsiRoomName() : null;
        const booking = await tx.meetingBooking.create({
          data: {
            organizationId,
            meetingTypeId: type.id,
            hostId: type.hostId,
            leadId: lead?.id ?? null,
            meetingId: meeting?.id ?? null,
            startsAt: new Date(slot.startsAt),
            endsAt: new Date(slot.endsAt),
            guestName: input.name,
            guestEmail: normalizedEmail,
            guestPhone: input.phone || null,
            locationType: type.locationType,
            locationDetails: roomName ?? type.locationDetails,
            answers: {
              ...input.answers,
              _questions: questions.data.map((question) => ({
                id: question.id,
                label: question.label,
              })),
            },
            cancellationTokenHash: managementTokenHash,
          },
          select: { id: true },
        });
        await tx.notification.create({
          data: {
            recipientId: type.hostId,
            organizationId,
            type: "MEETING_BOOKED",
            title: "New meeting booked",
            body: `${input.name} booked ${type.name} for ${formatInZone(new Date(slot.startsAt), host.meetingTimezone)}.`,
            href: lead
              ? `/dashboard/calls/${lead.id}`
              : "/dashboard/conversations/meetings/planned",
            dedupeKey: `meeting-booking:${booking.id}`,
          },
        });
        return {
          ok: true,
          bookingId: booking.id,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          timezone: host.meetingTimezone,
          typeName: type.name,
          locationType: type.locationType,
          locationDetails: roomName ?? type.locationDetails,
          organizationName: type.organization.name,
        } as const;
      },
      {
        timeout: 15000,
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      },
    );
    if (!booked.ok)
      return reply({ ok: false, message: booked.error }, booked.status);
    const when = formatInZone(new Date(booked.startsAt), booked.timezone);
    const managementPath = `/book/manage/${managementToken}`;
    const configuredUrl = process.env.APP_URL;
    const origin =
      configuredUrl && /^https?:\/\//.test(configuredUrl)
        ? configuredUrl.replace(/\/$/, "")
        : new URL(request.url).origin;
    const managementUrl = `${origin}${managementPath}`;
    const location =
      booked.locationType === "PHONE"
        ? "The host will call you."
        : booked.locationType === "IN_PERSON"
          ? `Location: ${booked.locationDetails}`
          : booked.locationType === "VIDEO"
            ? `Join video from 15 minutes before the meeting: ${managementUrl}/join`
            : `Join link: ${booked.locationDetails}`;
    const sent = await sendMail({
      to: input.email,
      subject: `Your ${booked.typeName} is booked`,
      text: `Hi ${input.name},\n\nYour ${booked.typeName} with ${booked.organizationName} is confirmed for ${when} (${booked.timezone}).\n${location}\n\nTo reschedule or cancel: ${managementUrl}\n\n— LeadHub`,
      html: `<p>Hi ${escapeHtml(input.name)},</p><p>Your <strong>${escapeHtml(booked.typeName)}</strong> with ${escapeHtml(booked.organizationName)} is confirmed for <strong>${escapeHtml(when)} (${escapeHtml(booked.timezone)})</strong>.</p><p>${escapeHtml(location)}</p><p><a href="${escapeHtml(managementUrl)}">Reschedule or cancel</a></p>`,
    });
    return reply(
      {
        ok: true,
        bookingId: booked.bookingId,
        startsAt: booked.startsAt,
        endsAt: booked.endsAt,
        emailSent: sent.ok,
        managementPath,
      },
      201,
    );
  } catch (error) {
    console.error("meeting_booking_failed", error);
    return reply(
      {
        ok: false,
        message: "We couldn't complete the booking. Please try again.",
      },
      500,
    );
  }
}
