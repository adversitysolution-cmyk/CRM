import { describe, expect, it } from "vitest"
import { buildRecords, cellToString, checkRecord, contactKeys, guessDetailType, guessTargets } from "@/lib/lead-import"
import type { CustomFieldDef } from "@/lib/custom-fields"
import { phoneLookupForms } from "@/lib/phone"

const defs: CustomFieldDef[] = [
  { id: "1", key: "budget", label: "Budget", type: "NUMBER", options: [] },
  { id: "2", key: "tier", label: "Tier", type: "SELECT", options: ["Gold", "Silver"] },
  { id: "3", key: "brands", label: "Brands", type: "MULTI_SELECT", options: ["Dell", "HP"] },
]

describe("cellToString", () => {
  it("keeps phone numbers whole and dates readable", () => {
    expect(cellToString(9876543210)).toBe("9876543210")
    expect(cellToString(9.876543210e9)).toBe("9876543210")
    expect(cellToString(12.5)).toBe("12.5")
    expect(cellToString(new Date("2026-10-13T00:00:00Z"))).toBe("2026-10-13")
    expect(cellToString("2026-10-13T00:00:00.000Z")).toBe("2026-10-13")
    expect(cellToString("  hi ")).toBe("hi")
    expect(cellToString(null)).toBe("")
    expect(cellToString(NaN)).toBe("")
  })
})

describe("guessTargets", () => {
  it("recognises common headings, once each", () => {
    expect(guessTargets(["Customer Name", "Mobile No.", "E-mail", "Remarks", "Budget", "Mobile", "Whatever"], defs)).toEqual(["name", "phone", "email", "notes", "custom:budget", "skip", "skip"])
  })
})

describe("guessTargets for interest", () => {
  it("recognises a column naming the product they asked about", () => {
    expect(guessTargets(["Name", "Interested In"], defs)).toEqual(["name", "interest"])
  })
})

describe("guessDetailType", () => {
  it("picks the narrowest type that fits", () => {
    expect(guessDetailType(["10,000", "₹ 25000", ""])).toBe("NUMBER")
    expect(guessDetailType(["2026-01-02", "2026-02-03"])).toBe("DATE")
    expect(guessDetailType(["10", "ten"])).toBe("TEXT")
    expect(guessDetailType([])).toBe("TEXT")
  })
})

describe("buildRecords", () => {
  it("maps columns, leaves out empty rows, and routes new-detail columns", () => {
    const rows = [["Asha", "9876543210", "", "50000", "x"], ["", "", "", "", ""], ["", "", "", "", "only new"]]
    const { records, lines } = buildRecords(rows, ["name", "phone", "skip", "custom:budget", "new"], (column) => (column === 4 ? "city" : null))
    expect(lines).toEqual([2, 4])
    expect(records).toEqual([
      { name: "Asha", phone: "9876543210", email: "", notes: "", interest: "", custom: { budget: "50000", city: "x" } },
      { name: "", phone: "", email: "", notes: "", interest: "", custom: { city: "only new" } },
    ])
  })
})

describe("checkRecord", () => {
  const base = { name: "Asha", phone: "", email: "", notes: "", interest: "", custom: {} }
  it("standardises phone and email", () => {
    const result = checkRecord({ ...base, phone: "98765 43210", email: " Asha@Example.COM " }, defs, "IN")
    expect(result).toMatchObject({ ok: true, phone: "+919876543210", email: "asha@example.com" })
  })
  it("rejects a wrong phone or email, and an empty row", () => {
    expect(checkRecord({ ...base, phone: "989898787" }, defs, "IN")).toMatchObject({ ok: false })
    expect(checkRecord({ ...base, email: "nope" }, defs, "IN")).toMatchObject({ ok: false })
    expect(checkRecord({ ...base, name: "" }, defs, "IN")).toMatchObject({ ok: false })
  })
  it("allows a row with only a phone", () => {
    expect(checkRecord({ ...base, name: "", phone: "9876543210" }, defs, "IN")).toMatchObject({ ok: true, name: null })
  })
  it("keeps good extra answers, drops bad ones and says so", () => {
    const result = checkRecord({ ...base, custom: { budget: "₹ 1,25,000", tier: "Bronze", brands: "dell; HP" } }, defs, "IN")
    expect(result).toMatchObject({ ok: true, custom: { budget: 125000, brands: ["Dell", "HP"] } })
    if (result.ok) {
      expect(result.custom.tier).toBeUndefined()
      expect(result.dropped).toHaveLength(1)
    }
  })
})

describe("repeat detection helpers", () => {
  it("lists every way a number may be stored", () => {
    expect(phoneLookupForms("+919876543210").sort()).toEqual(["+919876543210", "09876543210", "9876543210", "919876543210"].sort())
  })
  it("builds keys from phone and email", () => {
    expect(contactKeys("+911", "a@b.co")).toEqual(["p:+911", "e:a@b.co"])
    expect(contactKeys(null, null)).toEqual([])
  })
})
