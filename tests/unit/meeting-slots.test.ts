import { describe, expect, it } from "vitest";
import { computeMeetingSlots } from "@/lib/meeting-slots";

describe("public meeting slots", () => {
  const base = {
    date: "2026-10-08",
    timezone: "Asia/Kolkata",
    durationMinutes: 30,
    bufferMinutes: 10,
    minimumNoticeHours: 0,
    bookingHorizonDays: 30,
    windows: [{ startMinute: 540, endMinute: 600 }],
    busy: [],
    now: new Date("2026-10-07T00:00:00Z"),
  };

  it("converts host wall-clock hours to UTC instants", () => {
    expect(computeMeetingSlots(base).map((slot) => slot.startsAt)).toEqual([
      "2026-10-08T03:30:00.000Z",
      "2026-10-08T03:45:00.000Z",
      "2026-10-08T04:00:00.000Z",
    ]);
  });

  it("removes slots that collide with booked appointments and buffers", () => {
    const busy = [
      {
        startsAt: new Date("2026-10-08T03:30:00.000Z"),
        endsAt: new Date("2026-10-08T04:00:00.000Z"),
        bufferMinutes: 10,
      },
    ];
    expect(computeMeetingSlots({ ...base, busy })).toEqual([]);
  });

  it("respects notice and closed days", () => {
    expect(computeMeetingSlots({ ...base, minimumNoticeHours: 48 })).toEqual(
      [],
    );
    expect(computeMeetingSlots({ ...base, windows: [] })).toEqual([]);
  });

  it("uses the correct UTC offset on a daylight-saving change", () => {
    const slots = computeMeetingSlots({
      ...base,
      date: "2026-03-29",
      timezone: "Europe/London",
      now: new Date("2026-03-28T00:00:00Z"),
      windows: [{ startMinute: 540, endMinute: 600 }],
    });
    expect(slots[0]?.startsAt).toBe("2026-03-29T08:00:00.000Z");
  });
});
