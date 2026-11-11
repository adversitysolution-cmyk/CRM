import { describe, expect, it } from "vitest"
import { launchCheck, assessNumber, dailyLimitOf, describeLimit, type NumberFacts } from "@/lib/whatsapp/readiness"

const good: NumberFacts = { connectionOk: true, checkedAt: new Date(), phoneStatus: "CONNECTED", codeVerification: "VERIFIED", nameStatus: "APPROVED", accountReview: "APPROVED", businessVerification: "verified", subscribed: true, qualityRating: "GREEN", tier: "TIER_1K" }
const state = (facts: NumberFacts, key: string) => assessNumber(facts).checks.find((check) => check.key === key)!.state

describe("is a WhatsApp number ready", () => {
  it("is ready when Meta says everything is in order", () => {
    const result = assessNumber(good)
    expect(result.ready).toBe(true)
    expect(result.dailyLimit).toBe(1000)
    expect(result.dailyLimitText).toBe("1,000 people a day")
    expect(result.checks.find((check) => check.key === "payment")?.state).toBe("unknown")
  })
  it("says nothing has been checked until Meta has answered", () => {
    expect(assessNumber({ ...good, checkedAt: null })).toMatchObject({ level: "unchecked", ready: false, checks: [] })
  })
  it("is blocked by a dead token, an unfinished registration or an unverified code", () => {
    expect(assessNumber({ ...good, connectionOk: false }).ready).toBe(false)
    expect(assessNumber({ ...good, phoneStatus: "PENDING" }).ready).toBe(false)
    expect(assessNumber({ ...good, codeVerification: "NOT_VERIFIED" }).ready).toBe(false)
  })
  it("waits, without stopping, while Meta reviews the display name or the account", () => {
    const reviewing = assessNumber({ ...good, nameStatus: "PENDING_REVIEW", accountReview: "PENDING" })
    expect(reviewing.ready).toBe(true)
    expect(reviewing.level).toBe("attention")
    expect(state({ ...good, nameStatus: "PENDING_REVIEW" }, "name")).toBe("warn")
  })
  it("stops on a rejected name or account", () => {
    expect(assessNumber({ ...good, nameStatus: "DECLINED" }).ready).toBe(false)
    expect(assessNumber({ ...good, accountReview: "REJECTED" }).ready).toBe(false)
  })
  it("keeps an unverified business and a missing webhook as warnings that explain the limits", () => {
    const result = assessNumber({ ...good, businessVerification: "not_verified", subscribed: false })
    expect(result.ready).toBe(true)
    expect(result.level).toBe("attention")
    expect(result.checks.find((check) => check.key === "business")?.detail).toMatch(/limit stays low/)
    expect(state({ ...good, subscribed: false }, "webhook")).toBe("warn")
  })
  it("never treats a fact Meta did not give as a pass", () => {
    const sparse = assessNumber({ ...good, nameStatus: null, businessVerification: null, subscribed: null, qualityRating: null, tier: null })
    for (const key of ["name", "business", "webhook", "quality", "limit"]) expect(sparse.checks.find((check) => check.key === key)?.state).toBe("unknown")
    expect(sparse.dailyLimit).toBeNull()
  })
  it("reads daily limits", () => {
    expect(dailyLimitOf("TIER_250")).toBe(250)
    expect(dailyLimitOf("TIER_UNLIMITED")).toBe(Number.POSITIVE_INFINITY)
    expect(dailyLimitOf("WHATEVER")).toBeNull()
    expect(describeLimit("TIER_2K")).toBe("2,000 people a day")
    expect(describeLimit("TIER_UNLIMITED")).toBe("No daily limit")
    expect(describeLimit(null)).toBe("Not reported by Meta yet")
  })
  it("calls a red quality rating a blocker for offers and a yellow one a warning", () => {
    expect(state({ ...good, qualityRating: "RED" }, "quality")).toBe("blocked")
    expect(state({ ...good, qualityRating: "YELLOW" }, "quality")).toBe("warn")
  })
})

describe("whether a number may start a campaign", () => {
  it("lets a healthy number through, and a test number always", () => {
    expect(launchCheck(assessNumber(good), false).ok).toBe(true)
    expect(launchCheck(assessNumber({ ...good, checkedAt: null }), true).ok).toBe(true)
  })
  it("turns away a number Meta has not been asked about, and says what to do", () => {
    const answer = launchCheck(assessNumber({ ...good, checkedAt: null }), false)
    expect(answer.ok).toBe(false)
    if (!answer.ok) expect(answer.message).toMatch(/Refresh from Meta/)
  })
  it("turns away a number with a stopper and names it, but not one with only a warning", () => {
    const refused = launchCheck(assessNumber({ ...good, connectionOk: false }), false)
    expect(refused.ok).toBe(false)
    if (!refused.ok) expect(refused.message).toMatch(/Connection to Meta/)
    expect(launchCheck(assessNumber({ ...good, nameStatus: "PENDING_REVIEW", qualityRating: "YELLOW" }), false).ok).toBe(true)
  })
})
