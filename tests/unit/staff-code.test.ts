import { describe, expect, it } from "vitest"
import { makeStaffCode, normalizeStaffRef } from "@/lib/staff-code"

describe("staff codes", () => {
  it("make a readable code from the first name", () => {
    expect(makeStaffCode("Priya Nair", new Set())).toBe("PRIYA01")
    expect(makeStaffCode("ravi kumar", new Set())).toBe("RAVI01")
  })
  it("skip codes already taken, so two Priyas are told apart", () => {
    expect(makeStaffCode("Priya Sharma", new Set(["PRIYA01", "PRIYA02"]))).toBe("PRIYA03")
  })
  it("cope with short, missing or non-letter names", () => {
    expect(makeStaffCode("Al", new Set())).toMatch(/^[A-Z0-9]{3,12}$/)
    expect(makeStaffCode(null, new Set())).toBe("STAFF01")
    expect(makeStaffCode("!!!", new Set())).toBe("STAFF01")
  })
  it("always give a valid, unused code even when a first name is very common", () => {
    const taken = new Set(Array.from({ length: 99 }, (_, i) => `RAVI${String(i + 1).padStart(2, "0")}`))
    const code = makeStaffCode("Ravi", taken)
    expect(taken.has(code)).toBe(false)
    expect(normalizeStaffRef(code)).toBe(code)
  })
})

describe("typed staff IDs", () => {
  it("ignore case, spaces and dashes", () => {
    expect(normalizeStaffRef(" pri-ya 01 ")).toBe("PRIYA01")
  })
  it("refuse anything that is not a plausible code", () => {
    for (const bad of ["", "ab", "a".repeat(13), "PRIYA@01", "<script>", null, undefined, 42]) expect(normalizeStaffRef(bad)).toBeNull()
  })
})
