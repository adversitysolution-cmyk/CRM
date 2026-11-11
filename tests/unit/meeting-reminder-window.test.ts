import { describe, expect, it } from "vitest";
import { reminderWindow } from "@/lib/meeting-reminder-window";

describe("meeting reminder windows", () => {
  it("keeps 24-hour and one-hour reminders disjoint", () => {
    const now = new Date("2026-10-07T12:00:00.000Z");
    const day = reminderWindow("24h", now);
    const hour = reminderWindow("1h", now);
    expect(day.gt).toEqual(hour.lte);
    expect(day.lte).toEqual(new Date("2026-10-08T12:00:00.000Z"));
    expect(hour.gt).toEqual(now);
  });
  it("selects bookings starting in the next ten minutes", () => {
    const now = new Date("2026-10-07T12:00:00.000Z");
    expect(reminderWindow("10m", now)).toEqual({
      gt: now,
      lte: new Date("2026-10-07T12:10:00.000Z"),
    });
  });
});
