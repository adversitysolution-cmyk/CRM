import { describe, expect, it } from "vitest"
import {
  customFieldInputSchema,
  displayCustomValue,
  parseCustomValues,
  slugifyFieldKey,
  uniqueFieldKey,
  type CustomFieldDef,
} from "@/lib/custom-fields"

const defs: CustomFieldDef[] = [
  { id: "1", key: "budget", label: "Budget", type: "NUMBER", options: [] },
  { id: "2", key: "city", label: "City", type: "TEXT", options: [] },
  { id: "3", key: "visit", label: "Visit date", type: "DATE", options: [] },
  { id: "4", key: "tier", label: "Tier", type: "SELECT", options: ["Gold", "Silver"] },
  { id: "5", key: "brands", label: "Brands", type: "MULTI_SELECT", options: ["Dell", "HP", "Apple"] },
]

describe("parseCustomValues", () => {
  it("keeps valid answers with the right types", () => {
    const { values, errors } = parseCustomValues(defs, { budget: "1,25,000", city: "  Bengaluru ", visit: "2026-10-13", tier: "gold", brands: ["dell", "Apple", "dell"] })
    expect(errors).toEqual({})
    expect(values).toEqual({ budget: 125000, city: "Bengaluru", visit: "2026-10-13", tier: "Gold", brands: ["Dell", "Apple"] })
  })

  it("leaves blank answers out and ignores keys that are not defined", () => {
    const { values, errors } = parseCustomValues(defs, { budget: "", city: "   ", tier: null, brands: [], hacked: "x", __proto__: "y" })
    expect(values).toEqual({})
    expect(errors).toEqual({})
  })

  it("reports each problem against its own field", () => {
    const { values, errors } = parseCustomValues(defs, { budget: "lots", visit: "2026-02-30", tier: "Bronze", brands: ["Dell", "Acer"], city: "x".repeat(501) })
    expect(values).toEqual({})
    expect(Object.keys(errors).sort()).toEqual(["brands", "budget", "city", "tier", "visit"])
  })

  it("accepts zero and rejects non-finite numbers", () => {
    expect(parseCustomValues(defs, { budget: 0 }).values).toEqual({ budget: 0 })
    expect(parseCustomValues(defs, { budget: "Infinity" }).errors.budget).toBeTruthy()
  })
})

describe("field definitions", () => {
  it("makes stable, unique keys", () => {
    expect(slugifyFieldKey("Preferred Brand!")).toBe("preferred_brand")
    expect(slugifyFieldKey("!!!")).toBe("detail")
    expect(uniqueFieldKey("Budget", ["budget"])).toBe("budget_2")
    expect(uniqueFieldKey("Budget", ["budget", "budget_2"])).toBe("budget_3")
  })

  it("needs at least two different choices for a choice field", () => {
    expect(customFieldInputSchema.safeParse({ label: "Tier", type: "SELECT", options: ["Gold"] }).success).toBe(false)
    expect(customFieldInputSchema.safeParse({ label: "Tier", type: "SELECT", options: ["Gold", "gold"] }).success).toBe(false)
    expect(customFieldInputSchema.safeParse({ label: "Tier", type: "SELECT", options: ["Gold", "Silver"] }).success).toBe(true)
    expect(customFieldInputSchema.safeParse({ label: "City", type: "TEXT" }).success).toBe(true)
    expect(customFieldInputSchema.safeParse({ label: "  ", type: "TEXT" }).success).toBe(false)
  })

  it("shows values the way people read them", () => {
    expect(displayCustomValue(defs[4], ["Dell", "HP"])).toBe("Dell, HP")
    expect(displayCustomValue(defs[2], "2026-10-13")).toMatch(/13 Oct 2026|Oct 13, 2026/)
    expect(displayCustomValue(defs[0], 0)).toBe("0")
    expect(displayCustomValue(defs[0], undefined)).toBe("")
  })
})
