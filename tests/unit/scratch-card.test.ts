import { describe, expect, it } from "vitest"
import { checkScratchCard, discountFor, phoneKey, scratchWindow } from "@/lib/scratch-card"

const fmt = (date: Date) => date.toISOString().slice(0, 10)

describe("phoneKey", () => {
  it("matches the same person across formats", () => {
    expect(phoneKey("+91 98765 43210")).toBe("9876543210")
    expect(phoneKey("98765-43210")).toBe("9876543210")
    expect(phoneKey("919876543210")).toBe("9876543210")
  })
  it("refuses numbers too short to match on", () => {
    expect(phoneKey("12345")).toBeNull()
    expect(phoneKey(null)).toBeNull()
  })
})

describe("discountFor", () => {
  it("takes a percentage off the whole sale", () => {
    expect(discountFor(1000, { discountType: "PERCENT", discountValue: 10 })).toEqual({ discount: 100, newTotal: 900 })
  })
  it("rounds percentages to paise", () => {
    expect(discountFor(999, { discountType: "PERCENT", discountValue: 15 })).toEqual({ discount: 149.85, newTotal: 849.15 })
  })
  it("caps a fixed amount at the sale total", () => {
    expect(discountFor(300, { discountType: "AMOUNT", discountValue: 500 })).toEqual({ discount: 300, newTotal: 0 })
  })
  it("takes a fixed amount off", () => {
    expect(discountFor(2000, { discountType: "AMOUNT", discountValue: 250 })).toEqual({ discount: 250, newTotal: 1750 })
  })
})

describe("checkScratchCard", () => {
  const now = new Date("2026-12-16T10:00:00Z")
  type Campaign = { status: "ACTIVE" | "PAUSED" | "ARCHIVED"; startsAt: Date | null; endsAt: Date | null }
  const active: Campaign = { status: "ACTIVE", startsAt: null, endsAt: null }
  const check = (card: { status: "ISSUED" | "REDEEMED" | "VOID"; redeemedAt: Date | null }, campaign: Campaign = active) =>
    checkScratchCard({ card, campaign, now, formatDay: fmt }).state

  it("is valid when issued to an active campaign", () => {
    expect(check({ status: "ISSUED", redeemedAt: null })).toBe("valid")
  })
  it("refuses a used or cancelled card whatever the dates say", () => {
    expect(check({ status: "REDEEMED", redeemedAt: now })).toBe("used")
    expect(check({ status: "VOID", redeemedAt: null })).toBe("void")
  })
  it("stops cards when the campaign is paused or archived", () => {
    expect(check({ status: "ISSUED", redeemedAt: null }, { ...active, status: "PAUSED" })).toBe("paused")
    expect(check({ status: "ISSUED", redeemedAt: null }, { ...active, status: "ARCHIVED" })).toBe("paused")
  })
  it("reports expired and not-yet-started campaigns", () => {
    expect(check({ status: "ISSUED", redeemedAt: null }, { ...active, endsAt: new Date("2026-12-01T00:00:00Z") })).toBe("expired")
    expect(check({ status: "ISSUED", redeemedAt: null }, { ...active, startsAt: new Date("2027-01-01T00:00:00Z") })).toBe("not_started")
  })
})

describe("scratchWindow", () => {
  it("runs from the start of the first day to the end of the last, in the company's time zone", () => {
    const window = scratchWindow("2026-12-01", "2026-12-31", "Asia/Kolkata")
    expect(window.startsAt?.toISOString()).toBe("2026-11-30T18:30:00.000Z")
    expect(window.endsAt?.toISOString()).toBe("2026-12-31T18:29:59.999Z")
  })
  it("leaves open ends open", () => {
    expect(scratchWindow("", "", "Asia/Kolkata")).toEqual({ startsAt: null, endsAt: null })
  })
})
