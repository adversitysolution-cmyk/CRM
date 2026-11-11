import { describe, expect, it } from "vitest"
import {
  customPlanKey,
  describeChange,
  entitlementsFromVersion,
  fallbackEntitlements,
  hasFeature,
  isLimitReached,
  limitOf,
  normaliseLimits,
  planEditSchema,
  remainingUnder,
} from "@/lib/entitlements"
import { planAllows } from "@/lib/plan"

const plan = { id: "p1", key: "PRO", name: "Pro" }
const version = { id: "v1", version: 2, features: ["WHATSAPP", "EMAIL", "NOT_A_FEATURE"], limits: { waNumbers: 2, waTemplates: null, junk: 5, waAgents: -3 }, priceMonthly: "2999.00" }

describe("entitlementsFromVersion", () => {
  it("keeps only known features and limits and reads the price as a number", () => {
    const e = entitlementsFromVersion(plan, version)
    expect(e.features).toEqual(["WHATSAPP", "EMAIL"])
    expect(e.limits).toEqual({ waNumbers: 2, waTemplates: null })
    expect(e.priceMonthly).toBe(2999)
    expect(e.planName).toBe("Pro")
    expect(e.version).toBe(2)
  })
  it("treats a limit the plan never mentions as no limit", () => {
    const e = entitlementsFromVersion(plan, version)
    expect(limitOf(e, "waBotFlows")).toBeNull()
    expect(limitOf(e, "waNumbers")).toBe(2)
    expect(limitOf(e, "waTemplates")).toBeNull()
  })
})

describe("fallbackEntitlements and planAllows", () => {
  it("matches what the three original plans included", () => {
    expect(hasFeature(fallbackEntitlements("BASIC"), "MEETING")).toBe(false)
    expect(hasFeature(fallbackEntitlements("PRO"), "MEETING")).toBe(true)
    expect(hasFeature(fallbackEntitlements("ENTERPRISE"), "PAYMENT")).toBe(true)
  })
  it("accepts either the old enum value or a resolved plan", () => {
    expect(planAllows("BASIC", "EMAIL")).toBe(true)
    expect(planAllows("BASIC", "QUOTATION")).toBe(false)
    expect(planAllows(entitlementsFromVersion(plan, { ...version, features: ["QUOTATION"] }), "QUOTATION")).toBe(true)
    expect(planAllows(entitlementsFromVersion(plan, { ...version, features: ["QUOTATION"] }), "EMAIL")).toBe(false)
  })
})

describe("limits", () => {
  it("never reaches a limit of null and stops at a number", () => {
    expect(isLimitReached(1_000_000, null)).toBe(false)
    expect(isLimitReached(4, 5)).toBe(false)
    expect(isLimitReached(5, 5)).toBe(true)
    expect(isLimitReached(0, 0)).toBe(true)
  })
  it("reports how many are left", () => {
    expect(remainingUnder(3, 10)).toBe(7)
    expect(remainingUnder(12, 10)).toBe(0)
    expect(remainingUnder(3, null)).toBeNull()
  })
  it("ignores junk values in stored limits", () => {
    expect(normaliseLimits({ waNumbers: "3", waAgents: 2.7, waTemplates: -1, waBotFlows: null })).toEqual({ waAgents: 2, waBotFlows: null })
    expect(normaliseLimits(null)).toEqual({})
  })
})

describe("planEditSchema", () => {
  it("accepts a normal edit and drops unknown features and limits", () => {
    const parsed = planEditSchema.parse({ name: " Growth ", description: "", priceMonthly: "1500", features: ["EMAIL", "EMAIL", "NOPE"], limits: { waNumbers: "2", waTemplates: "", other: "9" } })
    expect(parsed.name).toBe("Growth")
    expect(parsed.priceMonthly).toBe(1500)
    expect(parsed.features).toEqual(["EMAIL"])
    expect(parsed.limits).toEqual({ waNumbers: 2, waTemplates: null })
  })
  it("treats an empty price as not set and rejects bad input", () => {
    expect(planEditSchema.parse({ name: "Plan", priceMonthly: "", features: [], limits: {} }).priceMonthly).toBeNull()
    expect(planEditSchema.safeParse({ name: "P", features: [], limits: {} }).success).toBe(false)
    expect(planEditSchema.safeParse({ name: "Plan", priceMonthly: "-5", features: [], limits: {} }).success).toBe(false)
    expect(planEditSchema.safeParse({ name: "Plan", features: [], limits: { waNumbers: "-1" } }).success).toBe(false)
  })
})

describe("describeChange", () => {
  const before = { features: ["EMAIL", "WHATSAPP"], limits: { waNumbers: 1, waTemplates: 10 }, priceMonthly: 1000 }
  it("says nothing changed when nothing did", () => {
    expect(describeChange(before, { ...before, features: ["WHATSAPP", "EMAIL"] }).nothing).toBe(true)
  })
  it("lists added and removed features, limit changes and a price change", () => {
    const change = describeChange(before, { features: ["EMAIL", "MEETING"], limits: { waNumbers: 1, waTemplates: null }, priceMonthly: 1200 })
    expect(change.featuresAdded).toEqual(["MEETING"])
    expect(change.featuresRemoved).toEqual(["WHATSAPP"])
    expect(change.limitChanges).toEqual([{ key: "waTemplates", from: 10, to: null }])
    expect(change.price).toEqual({ from: 1000, to: 1200 })
    expect(change.nothing).toBe(false)
  })
})

describe("customPlanKey", () => {
  it("makes a readable unique key", () => {
    expect(customPlanKey("Acme Traders – Special!", [])).toBe("custom-acme-traders-special")
    expect(customPlanKey("Acme", ["custom-acme"])).toBe("custom-acme-2")
    expect(customPlanKey("!!!", [])).toBe("custom-plan")
  })
})
