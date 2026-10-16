import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { formatDateInZone } from "@/lib/timezone";
import { ManageMeetingBooking } from "@/components/meetings/manage-meeting-booking";
import { hashMeetingManagementToken } from "@/lib/meeting-management-token";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Manage booking",
  robots: { index: false, follow: false },
};

export default async function ManageBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ booked?: string }>;
}) {
  const { token } = await params;
  const { booked } = await searchParams;
  const hash = hashMeetingManagementToken(token);
  if (!hash) notFound();
  const booking = await prisma.meetingBooking.findUnique({
    where: {
      cancellationTokenHash: hash,
    },
    include: {
      meetingType: {
        select: {
          name: true,
          bookingHorizonDays: true,
          isActive: true,
          locationType: true,
          locationDetails: true,
          host: { select: { name: true } },
          organization: { select: { name: true } },
        },
      },
    },
  });
  if (!booking) notFound();
  const host = await prisma.membership.findFirst({
    where: { organizationId: booking.organizationId, userId: booking.hostId },
    select: { meetingTimezone: true, canHostMeetings: true },
  });
  return (
    <ManageMeetingBooking
      token={token}
      organizationName={booking.meetingType.organization.name}
      meetingName={booking.meetingType.name}
      hostName={booking.meetingType.host.name}
      guestName={booking.guestName}
      initialStatus={booking.status}
      initialStartsAt={booking.startsAt.toISOString()}
      initialEndsAt={booking.endsAt.toISOString()}
      timezone={host?.meetingTimezone ?? "UTC"}
      hostToday={formatDateInZone(new Date(), host?.meetingTimezone ?? "UTC")}
      horizonDays={booking.meetingType.bookingHorizonDays}
      canReschedule={Boolean(
        host?.canHostMeetings && booking.meetingType.isActive,
      )}
      locationType={booking.locationType ?? booking.meetingType.locationType}
      locationDetails={
        booking.locationDetails ?? booking.meetingType.locationDetails ?? ""
      }
      justBooked={booked === "1"}
    />
  );
}
