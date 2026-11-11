import { describe, expect, it } from "vitest"
import { formatMinutes, summariseResponses } from "@/lib/response-stats"
import { DEFAULT_HOURS, workingWaitMinutes } from "@/lib/business-hours"

describe("response summary", () => {
  it("averages, takes the middle, and counts answers within the target", () => {
    const summary = summariseResponses([
      { type: "REPLIED", minutes: 5 }, { type: "REPLIED", minutes: 10 }, { type: "REPLIED", minutes: 15 }, { type: "REPLIED", minutes: 60 },
      { type: "REPLY_OVERDUE", minutes: 20 },
    ], 15)
    expect(summary).toEqual({ answered: 4, averageMinutes: 23, medianMinutes: 13, withinTarget: 3, withinTargetPercent: 75, late: 1 })
  })
  it("says nothing when nobody was answered, instead of showing zeros that look like results", () => {
    expect(summariseResponses([], 15)).toEqual({ answered: 0, averageMinutes: null, medianMinutes: null, withinTarget: 0, withinTargetPercent: null, late: 0 })
    expect(summariseResponses([{ type: "REPLY_OVERDUE", minutes: 30 }], 15).late).toBe(1)
  })
  it("ignores an answer with no recorded wait", () => {
    expect(summariseResponses([{ type: "REPLIED", minutes: null }], 15).answered).toBe(0)
  })
  it("writes minutes in plain words", () => {
    expect(formatMinutes(null)).toBe("–")
    expect(formatMinutes(9)).toBe("9 min")
    expect(formatMinutes(125)).toBe("2 h 5 min")
    expect(formatMinutes(120)).toBe("2 h")
    expect(formatMinutes(1620)).toBe("1 d 3 h")
  })
})

describe("working wait", () => {
  const TZ = "Asia/Kolkata"
  const at = (iso: string) => new Date(iso)
  it("counts a full wait during opening hours", () => {
    expect(workingWaitMinutes(DEFAULT_HOURS, TZ, at("2026-10-19T05:00:00Z"), at("2026-10-19T05:12:00Z"))).toBe(12)
  })
  it("does not count the night: a 22:12 message answered at 09:20 waited 20 minutes", () => {
    expect(workingWaitMinutes(DEFAULT_HOURS, TZ, at("2026-10-19T16:42:00Z"), at("2026-10-20T03:50:00Z"))).toBe(20)
  })
  it("counts two days of opening time across a closed Sunday", () => {
    // Saturday 17:00 to Monday 10:00 = 2 h Saturday + 1 h Monday
    expect(workingWaitMinutes(DEFAULT_HOURS, TZ, at("2026-10-24T11:30:00Z"), at("2026-10-26T04:30:00Z"))).toBe(180)
  })
  it("counts plain elapsed time when no hours are set", () => {
    expect(workingWaitMinutes(null, TZ, at("2026-10-19T16:42:00Z"), at("2026-10-19T18:42:00Z"))).toBe(120)
  })
  it("is zero when there is no wait", () => {
    expect(workingWaitMinutes(DEFAULT_HOURS, TZ, at("2026-10-19T05:00:00Z"), at("2026-10-19T04:00:00Z"))).toBe(0)
  })
})
