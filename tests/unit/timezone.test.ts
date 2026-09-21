import { describe, expect, it } from "vitest"
import { zonedDayStartUtc, resolveDateRange } from "@/lib/timezone"

describe("zonedDayStartUtc", () => {
  it("2026-09-21 in Asia/Kolkata starts at 2026-09-20T18:30:00.000Z", () => {
    expect(zonedDayStartUtc("2026-09-21", "Asia/Kolkata").toISOString()).toBe(
      "2026-09-20T18:30:00.000Z"
    )
  })

  it("2026-09-21 in UTC starts at 2026-09-21T00:00:00.000Z", () => {
    expect(zonedDayStartUtc("2026-09-21", "UTC").toISOString()).toBe(
      "2026-09-21T00:00:00.000Z"
    )
  })

  it("2026-03-08 in America/New_York starts at 2026-03-08T05:00:00.000Z", () => {
    expect(zonedDayStartUtc("2026-03-08", "America/New_York").toISOString()).toBe(
      "2026-03-08T05:00:00.000Z"
    )
  })

  it("2026-03-09 in America/New_York (after DST) starts at 2026-03-09T04:00:00.000Z", () => {
    expect(zonedDayStartUtc("2026-03-09", "America/New_York").toISOString()).toBe(
      "2026-03-09T04:00:00.000Z"
    )
  })

  it("proves 8 March 2026 in New York is a 23-hour day", () => {
    const start = zonedDayStartUtc("2026-03-08", "America/New_York")
    const nextStart = zonedDayStartUtc("2026-03-09", "America/New_York")
    const hours = (nextStart.getTime() - start.getTime()) / (60 * 60 * 1000)
    expect(hours).toBe(23)
  })
})

describe("resolveDateRange", () => {
  it("treats `to` as inclusive of the whole last day", () => {
    const range = resolveDateRange("2026-09-01", "2026-09-21", "UTC")
    expect(range.gte?.toISOString()).toBe("2026-09-01T00:00:00.000Z")
    expect(range.lt?.toISOString()).toBe("2026-09-22T00:00:00.000Z")
  })
})
