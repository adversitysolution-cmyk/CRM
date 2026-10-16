import { prisma } from "@/lib/db";
import { hashMeetingManagementToken } from "@/lib/meeting-management-token";
import { canJoinJitsiBooking } from "@/lib/jitsi";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const hash = hashMeetingManagementToken(token);
  if (!hash) return Response.json({ error: "not_found" }, { status: 404 });
  const booking = await prisma.meetingBooking.findUnique({
    where: { cancellationTokenHash: hash },
    select: { id: true, status: true, startsAt: true, endsAt: true, hostPresentAt: true, guestWaitingAt: true, guestAdmittedAt: true },
  });
  if (!booking) return Response.json({ error: "not_found" }, { status: 404 });
  if (canJoinJitsiBooking(booking) && !booking.guestAdmittedAt) {
    await prisma.meetingBooking.updateMany({
      where: { id: booking.id, status: "CONFIRMED", guestAdmittedAt: null },
      data: { guestWaitingAt: new Date() },
    });
  }
  return Response.json({
    hostPresent: canJoinJitsiBooking(booking) &&
      Boolean(booking.hostPresentAt && booking.hostPresentAt.getTime() > Date.now() - 75_000),
    admitted: Boolean(booking.guestAdmittedAt),
    cancelled: booking.status !== "CONFIRMED",
  }, { headers: { "Cache-Control": "private, no-store" } });
}
