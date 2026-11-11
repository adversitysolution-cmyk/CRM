import { describe, expect, it } from "vitest"
import { rankCandidates, takeNext, type Candidate } from "@/lib/lead-assignment-rules"
import { describeConsent, lifecycleOf } from "@/lib/lifecycle"

const person = (userId: string, openLeads: number, lastAssignedAt = 0): Candidate => ({ userId, name: userId, openLeads, lastAssignedAt })

describe("fair assignment", () => {
  it("prefers the person with the fewest open leads", () => {
    expect(rankCandidates([person("a", 5), person("b", 2), person("c", 9)])[0].userId).toBe("b")
  })
  it("breaks a tie with whoever was given a lead longest ago", () => {
    expect(rankCandidates([person("a", 3, 200), person("b", 3, 100)])[0].userId).toBe("b")
  })
  it("shares a batch out instead of giving everything to one person", () => {
    const pool = [person("a", 0), person("b", 0), person("c", 0)]
    const picked = Array.from({ length: 6 }, (_, i) => takeNext(pool, [], 1000 + i)!.userId)
    expect(picked.filter((id) => id === "a")).toHaveLength(2)
    expect(picked.filter((id) => id === "b")).toHaveLength(2)
    expect(picked.filter((id) => id === "c")).toHaveLength(2)
  })
  it("skips excluded people and returns null when nobody is left", () => {
    expect(takeNext([person("a", 0), person("b", 4)], ["a"])?.userId).toBe("b")
    expect(takeNext([person("a", 0)], ["a"])).toBeNull()
    expect(takeNext([])).toBeNull()
  })
})

describe("lifecycle", () => {
  const base = { stageId: "s1", isWonStage: false, isLostStage: false, lastContactedAt: null }
  it("works out the state from what is stored", () => {
    expect(lifecycleOf({ ...base, stageId: null })).toBe("waiting")
    expect(lifecycleOf(base)).toBe("new")
    expect(lifecycleOf({ ...base, lastContactedAt: new Date() })).toBe("active")
    expect(lifecycleOf({ ...base, isWonStage: true })).toBe("customer")
    expect(lifecycleOf({ ...base, hasPurchase: true })).toBe("customer")
    expect(lifecycleOf({ ...base, isLostStage: true })).toBe("lost")
    expect(lifecycleOf({ ...base, dormant: true })).toBe("inactive")
    expect(lifecycleOf({ ...base, nurturing: true })).toBe("nurturing")
    // Someone who bought is a customer even if they were set aside, and a lost lead stays lost.
    expect(lifecycleOf({ ...base, dormant: true, isWonStage: true })).toBe("customer")
    expect(lifecycleOf({ ...base, dormant: true, isLostStage: true })).toBe("lost")
  })
})

describe("consent per channel", () => {
  const now = new Date("2026-10-19T10:00:00Z")
  const dateLabel = (date: Date) => date.toISOString().slice(0, 10)
  it("keeps email and WhatsApp separate", () => {
    const rows = describeConsent({ email: "a@b.com", emailStatus: "SUBSCRIBED", emailConfirmedAt: now, phone: "+919800000000", contact: { optInAt: null, optInSource: null, optOutAt: null, notOnWhatsAppAt: null, blockedAt: null, lastInboundAt: null }, now, dateLabel })
    expect(rows.find((row) => row.channel === "Email offers")?.status).toBe("yes")
    expect(rows.find((row) => row.channel === "WhatsApp offers")?.status).toBe("unknown")
  })
  it("treats a recent message as permission to reply", () => {
    const rows = describeConsent({ email: null, emailStatus: null, emailConfirmedAt: null, phone: "+919800000000", contact: { optInAt: null, optInSource: null, optOutAt: null, notOnWhatsAppAt: null, blockedAt: null, lastInboundAt: new Date(now.getTime() - 3_600_000) }, now, dateLabel })
    expect(rows.find((row) => row.channel === "WhatsApp replies")?.status).toBe("yes")
  })
  it("shows an opt-out", () => {
    const rows = describeConsent({ email: null, emailStatus: null, emailConfirmedAt: null, phone: "+919800000000", contact: { optInAt: now, optInSource: "form", optOutAt: now, notOnWhatsAppAt: null, blockedAt: null, lastInboundAt: null }, now, dateLabel })
    expect(rows[0].status).toBe("no")
  })
})
