import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashMeetingManagementToken } from "@/lib/meeting-management-token";
import {
  canJoinJitsiBooking,
  getJitsiConfig,
  isJitsiRoomName,
} from "@/lib/jitsi";
import { JitsiRoom } from "@/components/meetings/jitsi-room";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Join meeting",
  robots: { index: false, follow: false },
};

export default async function GuestMeetingRoomPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const hash = hashMeetingManagementToken(token);
  if (!hash) notFound();
  const booking = await prisma.meetingBooking.findUnique({
    where: { cancellationTokenHash: hash },
  });
  if (
    !booking ||
    booking.locationType !== "VIDEO" ||
    !isJitsiRoomName(booking.locationDetails)
  )
    notFound();
  const config = getJitsiConfig();
  if (!config) {
    return <p className="p-8">Video meetings are not configured yet.</p>;
  }
  if (!canJoinJitsiBooking(booking)) {
    return (
      <main className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-bold">The room is not open</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Join from 15 minutes before the scheduled start until one hour after
          it ends.
        </p>
      </main>
    );
  }
  return (
    <JitsiRoom
      publicUrl={config.publicUrl}
      roomName={booking.locationDetails}
      name={booking.guestName}
      email={booking.guestEmail}
      guestPresenceToken={token}
    />
  );
}
