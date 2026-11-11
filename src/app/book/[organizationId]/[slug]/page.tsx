import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { meetingQuestionSchema } from "@/lib/meeting-type-definition";
import { formatDateInZone } from "@/lib/timezone";
import { loadUnavailableDates } from "@/lib/meeting-slots";
import { PublicMeetingBooking } from "@/components/meetings/public-meeting-booking";
import { z } from "zod";
import { getJitsiConfig } from "@/lib/jitsi";
import { verifyLeadMeetingToken } from "@/lib/meeting-lead-link";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Book a meeting" };

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizationId: string; slug: string }>;
  searchParams: Promise<{ l?: string | string[] }>;
}) {
  const { organizationId, slug } = await params;
  const { l } = await searchParams;
  const type = await prisma.meetingType.findFirst({
    where: { organizationId, slug, isActive: true },
    include: {
      organization: { select: { name: true, subscriptionStatus: true } },
      host: { select: { name: true, active: true } },
    },
  });
  if (
    !type ||
    type.organization.subscriptionStatus === "SUSPENDED" ||
    !type.host.active ||
    (type.locationType === "VIDEO" && !getJitsiConfig())
  )
    notFound();
  const host = await prisma.membership.findFirst({
    where: { organizationId, userId: type.hostId, canHostMeetings: true },
    select: { id: true, meetingTimezone: true },
  });
  if (!host) notFound();
  const hostToday = formatDateInZone(new Date(), host.meetingTimezone);
  const unavailableDates = await prisma.$transaction((tx) =>
    loadUnavailableDates(tx, type, host.id, host.meetingTimezone, hostToday, type.bookingHorizonDays),
  );
  if (process.env.TURNSTILE_SECRET_KEY && !process.env.TURNSTILE_SITE_KEY)
    throw new Error("Meeting booking spam protection is misconfigured");
  const questions = z
    .array(meetingQuestionSchema)
    .max(10)
    .safeParse(type.questions);
  if (!questions.success) notFound();
  // A link sent from a lead opens with that person's details already filled in.
  const leadToken = typeof l === "string" ? l : undefined;
  const leadId = verifyLeadMeetingToken(leadToken);
  const lead = leadId
    ? await prisma.lead.findFirst({
        where: { id: leadId, organizationId },
        select: { name: true, email: true, phone: true },
      })
    : null;
  return (
    <PublicMeetingBooking
      organizationId={organizationId}
      slug={slug}
      leadToken={lead ? leadToken : undefined}
      prefill={lead ? { name: lead.name ?? "", email: lead.email ?? "", phone: lead.phone ?? "" } : undefined}
      organizationName={type.organization.name}
      hostName={type.host.name}
      title={type.name}
      description={type.description ?? ""}
      durationMinutes={type.durationMinutes}
      locationType={type.locationType}
      locationDetails={type.locationDetails ?? ""}
      timezone={host.meetingTimezone}
      hostToday={hostToday}
      unavailableDates={unavailableDates}
      horizonDays={type.bookingHorizonDays}
      questions={questions.data}
      turnstileSiteKey={
        process.env.TURNSTILE_SECRET_KEY
          ? process.env.TURNSTILE_SITE_KEY
          : undefined
      }
    />
  );
}
