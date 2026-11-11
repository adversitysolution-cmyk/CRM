import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import {
  formatDateInZone,
  formatInZone,
  zonedDayStartUtc,
} from "@/lib/timezone";
import { isValidLocalDate } from "@/lib/meeting-slots";
import { RemoveCalendarMeetingButton } from "@/components/meetings/remove-calendar-meeting-button";

export const metadata: Metadata = { title: "Meeting calendar" };

function monthShift(month: string, amount: number) {
  const [year, index] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, index - 1 + amount, 1));
  return date.toISOString().slice(0, 7);
}
function validMonth(month: string) {
  return (
    /^\d{4}-(0[1-9]|1[0-2])$/.test(month) &&
    Number(month.slice(0, 4)) >= 2000 &&
    Number(month.slice(0, 4)) <= 2100
  );
}

export default async function MeetingCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; day?: string }>;
}) {
  const { organization, membership } = await requireOrg();
  if (!membership.canHostMeetings)
    redirect("/dashboard");
  const params = await searchParams;
  const today = formatDateInZone(new Date(), membership.meetingTimezone);
  const month =
    params.month && validMonth(params.month) ? params.month : today.slice(0, 7);
  const nextMonth = monthShift(month, 1);
  const monthStart = `${month}-01`;
  const rangeStart = zonedDayStartUtc(monthStart, membership.meetingTimezone);
  const rangeEnd = zonedDayStartUtc(
    `${nextMonth}-01`,
    membership.meetingTimezone,
  );
  const selectedDay =
    params.day?.startsWith(`${month}-`) && isValidLocalDate(params.day)
      ? params.day
      : today.startsWith(month)
        ? today
        : monthStart;
  const [bookings, manualMeetings, followups] = await Promise.all([
    prisma.meetingBooking.findMany({
      where: {
        organizationId: organization.id,
        hostId: membership.userId,
        status: "CONFIRMED",
        startsAt: { gte: rangeStart, lt: rangeEnd },
      },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        guestName: true,
        guestEmail: true,
        leadId: true,
        locationType: true,
        meetingType: { select: { name: true } },
      },
      orderBy: { startsAt: "asc" },
    }),
    prisma.meeting.findMany({
      where: {
        organizationId: organization.id,
        createdById: membership.userId,
        status: "SCHEDULED",
        booking: { is: null },
        scheduledAt: { gte: rangeStart, lt: rangeEnd },
      },
      select: {
        id: true,
        scheduledAt: true,
        leadId: true,
        lead: { select: { name: true } },
      },
      orderBy: { scheduledAt: "asc" },
    }),
    prisma.lead.findMany({
      where: {
        organizationId: organization.id,
        assignedToId: membership.userId,
        nextFollowUpAt: { gte: rangeStart, lt: rangeEnd },
      },
      select: { id: true, name: true, nextFollowUpAt: true },
      orderBy: { nextFollowUpAt: "asc" },
    }),
  ]);
  const events = [
    ...bookings.map((item) => ({
      id: item.id,
      date: formatDateInZone(item.startsAt, membership.meetingTimezone),
      at: item.startsAt,
      title: `${item.meetingType.name} with ${item.guestName}`,
      detail: item.guestEmail,
      href: item.leadId ? `/dashboard/calls/${item.leadId}` : null,
      joinHref: item.locationType === "VIDEO" ? `/meet/host/${item.id}` : null,
      source: "booking" as const,
      kind: "meeting" as const,
    })),
    ...manualMeetings.map((item) => ({
      id: item.id,
      date: formatDateInZone(item.scheduledAt, membership.meetingTimezone),
      at: item.scheduledAt,
      title: `Meeting with ${item.lead.name ?? "lead"}`,
      detail: "Scheduled from lead",
      href: `/dashboard/calls/${item.leadId}`,
      joinHref: null,
      source: "manual" as const,
      kind: "meeting" as const,
    })),
    ...followups
      .filter((item) => item.nextFollowUpAt)
      .map((item) => ({
        id: item.id,
        date: formatDateInZone(
          item.nextFollowUpAt!,
          membership.meetingTimezone,
        ),
        at: item.nextFollowUpAt!,
        title: `Follow up with ${item.name ?? "lead"}`,
        detail: "Lead follow-up",
        href: `/dashboard/calls/${item.id}`,
        joinHref: null,
        source: "followup" as const,
        kind: "followup" as const,
      })),
  ];
  const byDay = new Map<string, typeof events>();
  for (const event of events)
    byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);
  const firstWeekday =
    (new Date(`${monthStart}T00:00:00Z`).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
  ).getUTCDate();
  const days = Array.from({ length: firstWeekday + daysInMonth }, (_, index) =>
    index < firstWeekday
      ? null
      : `${month}-${String(index - firstWeekday + 1).padStart(2, "0")}`,
  );
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${monthStart}T00:00:00Z`));
  const agenda = (byDay.get(selectedDay) ?? []).sort(
    (a, b) => a.at.getTime() - b.at.getTime(),
  );
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE5F7] pb-5">
        <div>
          <Link
            href="/dashboard/conversations/meetings"
            className="text-xs font-semibold text-neutral-500"
          >
            ← Meetings
          </Link>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
            Calendar
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Your meetings and assigned lead follow-ups in{" "}
            {membership.meetingTimezone}.
          </p>
        </div>
        <Link
          href={`/dashboard/conversations/meetings/calendar?month=${today.slice(0, 7)}&day=${today}`}
          className="rounded-xl border border-[#C7D1EE] bg-white px-4 py-2 text-sm font-semibold"
        >
          Today
        </Link>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <Link
              aria-label="Previous month"
              href={`?month=${monthShift(month, -1)}`}
              className="rounded-lg border px-3 py-1.5"
            >
              ←
            </Link>
            <h2 className="text-lg font-bold">{monthLabel}</h2>
            <Link
              aria-label="Next month"
              href={`?month=${nextMonth}`}
              className="rounded-lg border px-3 py-1.5"
            >
              →
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-7 text-center text-[11px] font-semibold text-neutral-500">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <span key={day} className="py-2">
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((day, index) =>
              day ? (
                <Link
                  key={day}
                  href={`?month=${month}&day=${day}`}
                  aria-label={`${day}, ${byDay.get(day)?.length ?? 0} activities`}
                  className={`flex min-h-16 flex-col items-center rounded-xl border p-2 text-sm ${day === selectedDay ? "border-brand bg-brand font-bold text-white" : "border-transparent hover:bg-[#ECF1FF]"}`}
                >
                  <span>{Number(day.slice(-2))}</span>
                  <span className="mt-2 flex gap-1">
                    {(byDay.get(day) ?? []).some(
                      (event) => event.kind === "meeting",
                    ) && <span className="size-1.5 rounded-full bg-blue-500" />}
                    {(byDay.get(day) ?? []).some(
                      (event) => event.kind === "followup",
                    ) && (
                      <span className="size-1.5 rounded-full bg-amber-500" />
                    )}
                  </span>
                </Link>
              ) : (
                <span key={`blank-${index}`} />
              ),
            )}
          </div>
          <div className="mt-5 flex gap-4 text-xs text-neutral-600">
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-blue-500" />
              Meeting
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-amber-500" />
              Follow-up
            </span>
          </div>
        </section>
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-lg font-bold">
            {new Intl.DateTimeFormat("en-US", {
              dateStyle: "full",
              timeZone: "UTC",
            }).format(new Date(`${selectedDay}T00:00:00Z`))}
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            {agenda.length} {agenda.length === 1 ? "activity" : "activities"}
          </p>
          <div className="mt-5 space-y-3">
            {agenda.length ? (
              agenda.map((event) => (
                <div
                  key={`${event.kind}-${event.id}`}
                  className="rounded-xl border border-[#E5EBFA] p-3"
                >
                  <div className="flex items-start gap-2">
                    <span
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${event.kind === "meeting" ? "bg-blue-500" : "bg-amber-500"}`}
                    />
                    <div>
                      <p className="text-xs font-semibold text-neutral-500">
                        {formatInZone(event.at, membership.meetingTimezone)}
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {event.title}
                      </p>
                      <p className="mt-1 text-xs text-neutral-600">
                        {event.detail}
                      </p>
                      {event.href && (
                        <Link
                          href={event.href}
                          className="mt-2 inline-block text-xs font-semibold underline"
                        >
                          View lead
                        </Link>
                      )}
                      {event.joinHref && (
                        <Link href={event.joinHref} target="_blank" rel="noopener noreferrer" className="mt-2 ml-3 inline-block text-xs font-semibold underline">
                          Join video as host
                        </Link>
                      )}
                      {event.kind === "meeting" && (
                        <RemoveCalendarMeetingButton
                          id={event.id}
                          source={event.source as "booking" | "manual"}
                          upcoming={event.at > new Date()}
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-neutral-500">
                No activities scheduled for this day.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
