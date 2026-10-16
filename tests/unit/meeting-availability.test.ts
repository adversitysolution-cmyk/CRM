import { describe, expect, it } from "vitest"
import { meetingAvailabilitySchema, validateAvailability } from "@/lib/meeting-availability"

describe("meeting availability validation", () => {
  const valid = {
    timezone: "Asia/Kolkata",
    windows: [
      { dayOfWeek: 1, startMinute: 540, endMinute: 720 },
      { dayOfWeek: 1, startMinute: 780, endMinute: 1020 },
    ],
    exceptions: [{ localDate: "2026-10-09", windows: [] }],
  }

  it("accepts split shifts and a full-day exception", () => {
    const parsed = meetingAvailabilitySchema.parse(valid)
    expect(validateAvailability(parsed)).toBeNull()
  })

  it("rejects overlapping windows and duplicate exception dates", () => {
    expect(validateAvailability({ ...valid, windows: [...valid.windows, { dayOfWeek: 1, startMinute: 700, endMinute: 800 }] })).toMatch(/overlap/)
    expect(validateAvailability({ ...valid, exceptions: [...valid.exceptions, valid.exceptions[0]] })).toMatch(/only once/)
  })

  it("rejects invalid time zones and impossible dates", () => {
    expect(validateAvailability({ ...valid, timezone: "Nowhere/Unknown" })).toMatch(/time zone/)
    expect(validateAvailability({ ...valid, exceptions: [{ localDate: "2026-02-30", windows: [] }] })).toMatch(/valid exception date/)
  })
})
