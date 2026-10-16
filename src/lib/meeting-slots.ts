import type { MeetingType, Prisma } from "@prisma/client";
import { addDays, zonedDayStartUtc } from "@/lib/timezone";

export type MeetingSlot = { startsAt: string; endsAt: string };

function localClock(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const field = (name: string) =>
    Number(parts.find((part) => part.type === name)?.value);
  return {
    date: `${field("year")}-${String(field("month")).padStart(2, "0")}-${String(field("day")).padStart(2, "0")}`,
    minute: field("hour") * 60 + field("minute"),
  };
}

export function isValidLocalDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

type Window = { startMinute: number; endMinute: number };
type Busy = { startsAt: Date; endsAt: Date; bufferMinutes: number };

export function computeMeetingSlots(input: {
  date: string;
  timezone: string;
  durationMinutes: number;
  bufferMinutes: number;
  minimumNoticeHours: number;
  bookingHorizonDays: number;
  windows: Window[];
  busy: Busy[];
  now?: Date;
}): MeetingSlot[] {
  if (!isValidLocalDate(input.date)) return [];
  const now = input.now ?? new Date();
  const dayStart = zonedDayStartUtc(input.date, input.timezone).getTime();
  const dayEnd = zonedDayStartUtc(
    addDays(input.date, 1),
    input.timezone,
  ).getTime();
  const noticeEnd = now.getTime() + input.minimumNoticeHours * 3600000;
  const horizonEnd = now.getTime() + input.bookingHorizonDays * 86400000;
  const durationMs = input.durationMinutes * 60000;
  const afterBufferMs = input.bufferMinutes * 60000;
  const slots: MeetingSlot[] = [];
  for (
    let start = Math.ceil(dayStart / 900000) * 900000;
    start + durationMs <= dayEnd;
    start += 900000
  ) {
    if (start < noticeEnd || start > horizonEnd) continue;
    const local = localClock(new Date(start), input.timezone);
    const localEnd = localClock(new Date(start + durationMs), input.timezone);
    if (local.date !== input.date || localEnd.date !== input.date) continue;
    if (
      !input.windows.some(
        (window) =>
          local.minute >= window.startMinute &&
          localEnd.minute <= window.endMinute,
      )
    )
      continue;
    if (
      input.busy.some(
        (item) =>
          start < item.endsAt.getTime() + item.bufferMinutes * 60000 &&
          start + durationMs + afterBufferMs > item.startsAt.getTime(),
      )
    )
      continue;
    slots.push({
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(start + durationMs).toISOString(),
    });
  }
  return slots;
}

export async function loadMeetingSlots(
  tx: Prisma.TransactionClient,
  type: MeetingType,
  membershipId: string,
  timezone: string,
  date: string,
  now = new Date(),
  excludeBookingId?: string,
) {
  if (!isValidLocalDate(date)) return [];
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const dayStart = zonedDayStartUtc(date, timezone);
  const dayEnd = zonedDayStartUtc(addDays(date, 1), timezone);
  const [weekly, exception, bookings, manualMeetings] = await Promise.all([
    tx.meetingAvailability.findMany({
      where: { organizationId: type.organizationId, membershipId, dayOfWeek },
      select: { startMinute: true, endMinute: true },
    }),
    tx.meetingDateException.findUnique({
      where: { membershipId_localDate: { membershipId, localDate: date } },
      select: { windows: true },
    }),
    tx.meetingBooking.findMany({
      where: {
        organizationId: type.organizationId,
        hostId: type.hostId,
        status: "CONFIRMED",
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        startsAt: { lt: new Date(dayEnd.getTime() + 2 * 3600000) },
        endsAt: { gt: new Date(dayStart.getTime() - 2 * 3600000) },
      },
      include: { meetingType: { select: { bufferMinutes: true } } },
    }),
    tx.meeting.findMany({
      where: {
        organizationId: type.organizationId,
        createdById: type.hostId,
        status: "SCHEDULED",
        booking: { is: null },
        scheduledAt: {
          gte: new Date(dayStart.getTime() - 2 * 3600000),
          lt: new Date(dayEnd.getTime() + 2 * 3600000),
        },
      },
      select: { scheduledAt: true },
    }),
  ]);
  const windows = exception
    ? Array.isArray(exception.windows)
      ? exception.windows.filter(
          (item): item is Window =>
            typeof item === "object" &&
            item !== null &&
            "startMinute" in item &&
            "endMinute" in item &&
            typeof item.startMinute === "number" &&
            typeof item.endMinute === "number",
        )
      : []
    : weekly;
  const busy = [
    ...bookings.map((booking) => ({
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      bufferMinutes: booking.meetingType.bufferMinutes,
    })),
    ...manualMeetings.map((meeting) => ({
      startsAt: meeting.scheduledAt,
      endsAt: new Date(meeting.scheduledAt.getTime() + 30 * 60000),
      bufferMinutes: 0,
    })),
  ];
  return computeMeetingSlots({
    date,
    timezone,
    durationMinutes: type.durationMinutes,
    bufferMinutes: type.bufferMinutes,
    minimumNoticeHours: type.minimumNoticeHours,
    bookingHorizonDays: type.bookingHorizonDays,
    windows,
    busy,
    now,
  });
}

/**
 * Dates in the booking window with no bookable time at all (day off, blocked,
 * fully booked, or inside the notice period). The booking calendar greys these
 * out, so visitors only see days where at least one time is open. Everything is
 * loaded in four queries, however long the booking window is.
 */
export async function loadUnavailableDates(
  tx: Prisma.TransactionClient,
  type: MeetingType,
  membershipId: string,
  timezone: string,
  fromDate: string,
  days: number,
  now = new Date(),
) {
  const dates = Array.from({ length: days + 1 }, (_, index) => addDays(fromDate, index));
  const rangeStart = new Date(zonedDayStartUtc(fromDate, timezone).getTime() - 2 * 3600000);
  const rangeEnd = new Date(zonedDayStartUtc(addDays(fromDate, days + 1), timezone).getTime() + 2 * 3600000);
  const [weekly, exceptions, bookings, manualMeetings] = await Promise.all([
    tx.meetingAvailability.findMany({
      where: { organizationId: type.organizationId, membershipId },
      select: { dayOfWeek: true, startMinute: true, endMinute: true },
    }),
    tx.meetingDateException.findMany({
      where: { membershipId, localDate: { in: dates } },
      select: { localDate: true, windows: true },
    }),
    tx.meetingBooking.findMany({
      where: { organizationId: type.organizationId, hostId: type.hostId, status: "CONFIRMED", startsAt: { lt: rangeEnd }, endsAt: { gt: rangeStart } },
      include: { meetingType: { select: { bufferMinutes: true } } },
    }),
    tx.meeting.findMany({
      where: { organizationId: type.organizationId, createdById: type.hostId, status: "SCHEDULED", booking: { is: null }, scheduledAt: { gte: rangeStart, lt: rangeEnd } },
      select: { scheduledAt: true },
    }),
  ]);
  const exceptionByDate = new Map(exceptions.map((row) => [row.localDate, row.windows]));
  const busy = [
    ...bookings.map((booking) => ({ startsAt: booking.startsAt, endsAt: booking.endsAt, bufferMinutes: booking.meetingType.bufferMinutes })),
    ...manualMeetings.map((meeting) => ({ startsAt: meeting.scheduledAt, endsAt: new Date(meeting.scheduledAt.getTime() + 30 * 60000), bufferMinutes: 0 })),
  ];
  const unavailable: string[] = [];
  for (const date of dates) {
    const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
    const exception = exceptionByDate.get(date);
    const windows: Window[] = exception !== undefined
      ? Array.isArray(exception)
        ? exception.filter((item): item is Window => typeof item === "object" && item !== null && "startMinute" in item && "endMinute" in item && typeof item.startMinute === "number" && typeof item.endMinute === "number")
        : []
      : weekly.filter((row) => row.dayOfWeek === dayOfWeek);
    const slots = computeMeetingSlots({
      date, timezone, durationMinutes: type.durationMinutes, bufferMinutes: type.bufferMinutes,
      minimumNoticeHours: type.minimumNoticeHours, bookingHorizonDays: type.bookingHorizonDays, windows, busy, now,
    });
    if (!slots.length) unavailable.push(date);
  }
  return unavailable;
}
