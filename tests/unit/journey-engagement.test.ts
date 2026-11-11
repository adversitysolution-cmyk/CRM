import { describe, expect, it } from "vitest"
import { isEngagementClick, MIN_HUMAN_CLICK_MS } from "@/lib/journeys/engagement"

const sentAt = new Date("2026-10-08T10:00:00Z")
const later = (ms: number) => new Date(sentAt.getTime() + ms)
const base = { clickMode: "main" as const, trackedUrl: "https://example.com/book", clickedUrl: "https://example.com/book", sentAt, clickedAt: later(60_000) }

describe("isEngagementClick", () => {
  it("counts a human-speed click on the main link", () => {
    expect(isEngagementClick(base)).toBe(true)
  })
  it("ignores other links in main mode but counts any link in any mode", () => {
    expect(isEngagementClick({ ...base, clickedUrl: "https://example.com/other" })).toBe(false)
    expect(isEngagementClick({ ...base, clickMode: "any", clickedUrl: "https://example.com/other" })).toBe(true)
  })
  it("ignores scanner-speed clicks and clicks on unsent messages", () => {
    expect(isEngagementClick({ ...base, clickedAt: later(MIN_HUMAN_CLICK_MS - 1) })).toBe(false)
    expect(isEngagementClick({ ...base, clickedAt: later(MIN_HUMAN_CLICK_MS) })).toBe(true)
    expect(isEngagementClick({ ...base, sentAt: null })).toBe(false)
  })
  it("never counts a main-mode click without a tracked link", () => {
    expect(isEngagementClick({ ...base, trackedUrl: null })).toBe(false)
    expect(isEngagementClick({ ...base, clickedUrl: null, clickMode: "any" })).toBe(false)
  })
})
