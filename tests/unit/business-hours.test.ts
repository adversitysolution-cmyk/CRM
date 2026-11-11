import { describe, expect, it } from "vitest"
import { addWorkingMinutes, DEFAULT_HOURS, describeOpening, isOpenAt, nextOpeningAt, parseBusinessHours, renderAfterHoursReply, summariseHours } from "@/lib/business-hours"

const TZ = "Asia/Kolkata"
// 2026-10-19 is a Monday. India is UTC+5:30, so 09:00 local is 03:30 UTC.
const at = (iso: string) => new Date(iso)

describe("business hours", () => {
  it("is open during the day and closed at night", () => {
    expect(isOpenAt(DEFAULT_HOURS, TZ, at("2026-10-19T04:00:00Z"))).toBe(true) // 09:30 Monday
    expect(isOpenAt(DEFAULT_HOURS, TZ, at("2026-10-19T16:42:00Z"))).toBe(false) // 22:12 Monday
    expect(isOpenAt(DEFAULT_HOURS, TZ, at("2026-10-19T03:29:00Z"))).toBe(false) // 08:59
    expect(isOpenAt(DEFAULT_HOURS, TZ, at("2026-10-19T13:30:00Z"))).toBe(false) // exactly 19:00 is closed
  })
  it("is closed all day on a closed day", () => {
    expect(isOpenAt(DEFAULT_HOURS, TZ, at("2026-10-25T06:00:00Z"))).toBe(false) // Sunday noon
  })
  it("is always open when no hours are set", () => {
    expect(isOpenAt(null, TZ, at("2026-10-19T20:00:00Z"))).toBe(true)
    expect(nextOpeningAt(null, TZ, at("2026-10-19T20:00:00Z"))?.toISOString()).toBe("2026-10-19T20:00:00.000Z")
  })
  it("finds the next opening after a night message", () => {
    expect(nextOpeningAt(DEFAULT_HOURS, TZ, at("2026-10-19T16:42:00Z"))?.toISOString()).toBe("2026-10-20T03:30:00.000Z")
  })
  it("returns the same moment when already open, and today's opening when before it", () => {
    expect(nextOpeningAt(DEFAULT_HOURS, TZ, at("2026-10-19T05:00:00Z"))?.toISOString()).toBe("2026-10-19T05:00:00.000Z")
    expect(nextOpeningAt(DEFAULT_HOURS, TZ, at("2026-10-19T01:00:00Z"))?.toISOString()).toBe("2026-10-19T03:30:00.000Z")
  })
  it("skips the closed Sunday", () => {
    expect(nextOpeningAt(DEFAULT_HOURS, TZ, at("2026-10-24T14:00:00Z"))?.toISOString()).toBe("2026-10-26T03:30:00.000Z") // Saturday 19:30 -> Monday 09:00
  })
  it("returns null when every day is closed", () => {
    const closed = parseBusinessHours({ mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null })!
    expect(nextOpeningAt(closed, TZ, at("2026-10-19T04:00:00Z"))).toBeNull()
  })
})

describe("working minutes", () => {
  it("counts a reply deadline from opening time for a night message", () => {
    expect(addWorkingMinutes(DEFAULT_HOURS, TZ, at("2026-10-19T16:42:00Z"), 15).toISOString()).toBe("2026-10-20T03:45:00.000Z") // 09:15 next day
  })
  it("is plain addition while open", () => {
    expect(addWorkingMinutes(DEFAULT_HOURS, TZ, at("2026-10-19T05:00:00Z"), 15).toISOString()).toBe("2026-10-19T05:15:00.000Z")
  })
  it("rolls over the closing time", () => {
    // 18:55 local + 15 working minutes = 5 minutes today, 10 tomorrow -> 09:10 next day
    expect(addWorkingMinutes(DEFAULT_HOURS, TZ, at("2026-10-19T13:25:00Z"), 15).toISOString()).toBe("2026-10-20T03:40:00.000Z")
  })
  it("is plain addition with no hours", () => {
    expect(addWorkingMinutes(null, TZ, at("2026-10-19T20:00:00Z"), 30).toISOString()).toBe("2026-10-19T20:30:00.000Z")
  })
})

describe("parsing and wording", () => {
  it("rejects a week that is not valid", () => {
    expect(parseBusinessHours(null)).toBeNull()
    expect(parseBusinessHours({ mon: { open: "19:00", close: "09:00" } })).toBeNull()
    expect(parseBusinessHours({ ...DEFAULT_HOURS, mon: { open: "9am", close: "7pm" } })).toBeNull()
  })
  it("accepts a valid week and pads single-digit hours", () => {
    const parsed = parseBusinessHours({ ...DEFAULT_HOURS, mon: { open: "9:00", close: "17:30" } })
    expect(parsed?.mon).toEqual({ open: "09:00", close: "17:30" })
  })
  it("describes when the team opens", () => {
    const now = at("2026-10-19T16:42:00Z")
    expect(describeOpening(at("2026-10-20T03:30:00Z"), now, TZ)).toBe("9:00 am tomorrow")
    expect(describeOpening(at("2026-10-19T17:00:00Z"), now, TZ)).toBe("10:30 pm today")
    expect(describeOpening(at("2026-10-26T03:30:00Z"), now, TZ)).toBe("9:00 am on Monday")
  })
  it("summarises runs of days", () => {
    expect(summariseHours(DEFAULT_HOURS)).toBe("Mon–Sat 9:00 am – 7:00 pm, Sun closed")
    expect(summariseHours(null)).toBe("Always open")
  })
  it("fills the after-hours message", () => {
    expect(renderAfterHoursReply(null, { company: "TechNest", opens: "9:00 am tomorrow" })).toContain("TechNest")
    expect(renderAfterHoursReply("Hi, back at {opens}", { company: "X", opens: "9 am" })).toBe("Hi, back at 9 am")
  })
})
