import { prisma } from "@/lib/db";
import { isValidLocalDate, loadMeetingSlots } from "@/lib/meeting-slots";
import { getJitsiConfig } from "@/lib/jitsi";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ organizationId: string; slug: string }> },
) {
  const { organizationId, slug } = await params;
  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isValidLocalDate(date))
    return Response.json({ message: "Choose a valid date" }, { status: 400 });
  const type = await prisma.meetingType.findFirst({
    where: { organizationId, slug, isActive: true },
    include: {
      organization: { select: { subscriptionStatus: true } },
      host: { select: { active: true } },
    },
  });
  if (
    !type ||
    type.organization.subscriptionStatus === "SUSPENDED" ||
    !type.host.active ||
    (type.locationType === "VIDEO" && !getJitsiConfig())
  )
    return Response.json(
      { message: "Booking page unavailable" },
      { status: 404 },
    );
  const membership = await prisma.membership.findFirst({
    where: { organizationId, userId: type.hostId, canHostMeetings: true },
  });
  if (!membership)
    return Response.json(
      { message: "Booking page unavailable" },
      { status: 404 },
    );
  const slots = await prisma.$transaction((tx) =>
    loadMeetingSlots(tx, type, membership.id, membership.meetingTimezone, date),
  );
  return Response.json(
    { slots, timezone: membership.meetingTimezone },
    { headers: { "Cache-Control": "no-store" } },
  );
}
