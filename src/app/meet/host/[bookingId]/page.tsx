import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrg } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  canJoinJitsiBooking,
  getJitsiConfig,
  isJitsiRoomName,
  signJitsiToken,
} from "@/lib/jitsi";
import { JitsiRoom } from "@/components/meetings/jitsi-room";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Join meeting",
  robots: { index: false, follow: false },
};

export default async function HostMeetingRoomPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = await params;
  const { organization, membership, user } = await requireOrg();
  if (
    !membership.canHostMeetings ||
    !user.active
  )
    notFound();
  const booking = await prisma.meetingBooking.findFirst({
    where: { id: bookingId, organizationId: organization.id, hostId: user.id },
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
        <Link
          href="/dashboard/conversations/meetings/planned"
          className="mt-5 inline-block underline"
        >
          Back to planned meetings
        </Link>
      </main>
    );
  }
  const jwt = signJitsiToken(config, {
    room: booking.locationDetails,
    userId: user.id,
    name: user.name || "Host",
    email: user.email,
    moderator: true,
    expiresAt: new Date(booking.endsAt.getTime() + 60 * 60_000),
  });
  return (
    <JitsiRoom
      publicUrl={config.publicUrl}
      roomName={booking.locationDetails}
      jwt={jwt}
      name={user.name || "Host"}
      email={user.email}
      hostBookingId={booking.id}
    />
  );
}
