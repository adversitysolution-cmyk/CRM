import { describe, expect, it } from "vitest"
import { daysNeeded, portfolioTier, checkLaunch, estimateCost, MAX_CAMPAIGN_RECIPIENTS, monthStart, roomToday, tally, tierCap, whatsappAudienceSchema, whyLeftOut, type ContactFlags } from "@/lib/whatsapp/campaign-rules"

const none: ContactFlags = { blockedAt: null, notOnWhatsAppAt: null, optOutAt: null, optInAt: null, lastInboundAt: null }
const at = new Date("2026-10-01T00:00:00Z")

describe("whyLeftOut", () => {
  it("lets a utility message go to someone with no history", () => expect(whyLeftOut("UTILITY", null, false)).toBeNull())
  it("needs permission for marketing: a tick on a form, or having written to us", () => {
    expect(whyLeftOut("MARKETING", null, false)).toBe("NO_PERMISSION")
    expect(whyLeftOut("MARKETING", { ...none, optInAt: at }, false)).toBeNull()
    expect(whyLeftOut("MARKETING", { ...none, lastInboundAt: at }, false)).toBeNull()
  })
  it("never sends to a blocked number, someone who opted out, or a number not on WhatsApp, whatever the template", () => {
    expect(whyLeftOut("UTILITY", { ...none, blockedAt: at }, false)).toBe("BLOCKED")
    expect(whyLeftOut("UTILITY", { ...none, optOutAt: at }, false)).toBe("OPTED_OUT")
    expect(whyLeftOut("UTILITY", { ...none, notOnWhatsAppAt: at }, false)).toBe("NOT_ON_WHATSAPP")
  })
  it("applies the repeat rule last", () => {
    expect(whyLeftOut("UTILITY", null, true)).toBe("RECENTLY_MESSAGED")
    expect(whyLeftOut("UTILITY", { ...none, blockedAt: at }, true)).toBe("BLOCKED")
  })
})

describe("tally", () => {
  it("counts who will get it and why the rest will not", () => {
    expect(tally([null, null, "BLOCKED", "NO_PERMISSION", "BLOCKED"])).toEqual({ total: 5, willSend: 2, leftOut: { BLOCKED: 2, NO_PERMISSION: 1 } })
    expect(tally([])).toEqual({ total: 0, willSend: 0, leftOut: {} })
  })
})

describe("tierCap and roomToday", () => {
  it("reads Meta's tiers, and assumes the starting one until told", () => {
    expect(tierCap("TIER_250")).toBe(250)
    expect(tierCap("TIER_1K")).toBe(1000)
    expect(tierCap("TIER_100K")).toBe(100000)
    expect(tierCap(null)).toBe(250)
    expect(tierCap("TIER_UNLIMITED")).toBeGreaterThan(1e12)
  })
  it("leaves what is left of today's allowance, never below zero", () => {
    expect(roomToday("TIER_250", 100)).toBe(150)
    expect(roomToday("TIER_250", 400)).toBe(0)
  })
})

describe("estimateCost", () => {
  it("multiplies and rounds to paise", () => {
    expect(estimateCost(1000, { price: 0.8631, currency: "INR" })).toBe(863.1)
    expect(estimateCost(3, { price: 0.115, currency: "INR" })).toBe(0.35)
  })
  it("says nothing when there is no rate", () => expect(estimateCost(10, null)).toBeNull())
})

describe("checkLaunch", () => {
  const base = { willSend: 100, category: "MARKETING" as const, campaignsThisMonth: 0, marketingThisMonth: 0, limits: { campaignsPerMonth: 2, marketingPerMonth: 1000 } }
  it("allows a campaign within the plan", () => expect(checkLaunch(base)).toEqual({ ok: true, problems: [] }))
  it("refuses an empty campaign and an oversized one", () => {
    expect(checkLaunch({ ...base, willSend: 0 }).ok).toBe(false)
    expect(checkLaunch({ ...base, willSend: MAX_CAMPAIGN_RECIPIENTS + 1, limits: { campaignsPerMonth: null, marketingPerMonth: null } }).problems[0]).toMatch(/at most/)
  })
  it("stops at the monthly campaign limit", () => expect(checkLaunch({ ...base, campaignsThisMonth: 2 }).problems[0]).toMatch(/allows 2 WhatsApp campaigns a month/))
  it("stops when the marketing messages would pass the monthly limit, and says how many are left", () => {
    const result = checkLaunch({ ...base, marketingThisMonth: 950 })
    expect(result.ok).toBe(false)
    expect(result.problems[0]).toMatch(/50 more/)
  })
  it("does not count utility messages against the marketing limit", () => expect(checkLaunch({ ...base, category: "UTILITY", marketingThisMonth: 5000 }).ok).toBe(true))
  it("treats null limits as no limit", () => expect(checkLaunch({ ...base, campaignsThisMonth: 99, marketingThisMonth: 99999, limits: { campaignsPerMonth: null, marketingPerMonth: null } }).ok).toBe(true))
})

describe("monthStart", () => {
  it("is the first of the month in the company's own time zone", () => {
    expect(monthStart("Asia/Kolkata", new Date("2026-10-16T08:00:00Z")).toISOString()).toBe("2026-09-30T18:30:00.000Z")
    expect(monthStart("UTC", new Date("2026-10-16T08:00:00Z")).toISOString()).toBe("2026-10-01T00:00:00.000Z")
  })
  it("uses the local month when UTC is already in the next month", () => {
    expect(monthStart("Asia/Kolkata", new Date("2026-10-31T20:00:00Z")).toISOString()).toBe("2026-10-31T18:30:00.000Z")
  })
})

describe("whatsappAudienceSchema", () => {
  it("accepts the simple cases", () => {
    expect(whatsappAudienceSchema.parse({ mode: "ALL" })).toMatchObject({ mode: "ALL", sourceIds: [], stageIds: [], includeNoPipeline: false })
    expect(whatsappAudienceSchema.safeParse({ mode: "FILTERED", from: "2026-01-02", to: "2026-01-01" }).success).toBe(false)
    expect(whatsappAudienceSchema.safeParse({ mode: "ALL", limit: 0 }).success).toBe(false)
  })
})

describe("the limit shared by all of a company's numbers", () => {
  it("is the highest tier any number reports", () => {
    expect(portfolioTier(["TIER_250", "TIER_1K", null])).toBe("TIER_1K")
    expect(portfolioTier(["tier_2k", "TIER_50"])).toBe("TIER_2K")
  })
  it("is unset when no number has reported one, so the starting limit applies", () => {
    expect(portfolioTier([null, undefined, "SOMETHING_NEW"])).toBeNull()
    expect(tierCap(portfolioTier([]))).toBe(250)
  })
})

describe("how many days a campaign needs", () => {
  it("finishes today when there is room", () => {
    expect(daysNeeded(100, 250, 250)).toBe(1)
  })
  it("counts what is left of today, then whole days at the limit", () => {
    expect(daysNeeded(1000, 250, 100)).toBe(5)
    expect(daysNeeded(251, 250, 0)).toBe(3)
  })
  it("is one day when there is no limit", () => {
    expect(daysNeeded(100000, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER - 40)).toBe(1)
  })
})
