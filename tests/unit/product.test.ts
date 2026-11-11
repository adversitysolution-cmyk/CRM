import { describe, expect, it } from "vitest"
import { checkSpecs, checkVariants, cleanProductUrl, parsePrice, parseWholeNumber, priceSummary, productInputSchema, variantLabel, type ProductFieldDef } from "@/lib/product"

const ram = { key: "ram", label: "RAM" }
const storage = { key: "storage", label: "Storage" }

describe("parsePrice", () => {
  it("reads rupee amounts and blanks", () => {
    expect(parsePrice("₹ 1,25,000")).toEqual({ ok: true, price: 125000 })
    expect(parsePrice("999.50")).toEqual({ ok: true, price: 999.5 })
    expect(parsePrice("")).toEqual({ ok: true, price: null })
    expect(parsePrice(null)).toEqual({ ok: true, price: null })
    expect(parsePrice(0)).toEqual({ ok: true, price: 0 })
  })
  it("rejects negatives, letters, too many decimals and absurd sizes", () => {
    for (const bad of ["-5", "abc", "10.999", "1e5", "9999999999"]) expect(parsePrice(bad).ok, bad).toBe(false)
  })
})

describe("parseWholeNumber", () => {
  it("reads counts and rejects anything else", () => {
    expect(parseWholeNumber("12")).toBe(12)
    expect(parseWholeNumber("")).toBe(0)
    expect(parseWholeNumber(null)).toBe(0)
    for (const bad of ["-1", "1.5", "abc", "2000000"]) expect(parseWholeNumber(bad), bad).toBeNull()
  })
})

describe("cleanProductUrl", () => {
  it("accepts web links, adds https, and refuses anything else", () => {
    expect(cleanProductUrl("shop.example.com/macbook")).toEqual({ ok: true, url: "https://shop.example.com/macbook" })
    expect(cleanProductUrl("")).toEqual({ ok: true, url: null })
    expect(cleanProductUrl("javascript:alert(1)").ok).toBe(false)
    expect(cleanProductUrl("ftp://x.com/a").ok).toBe(false)
  })
})

describe("variants", () => {
  const v = (optionValues: Record<string, string>, price: string | null = null) => ({ optionValues, sku: "", price, cost: null, openingStock: null })
  it("labels versions from their options in field order", () => {
    expect(variantLabel([ram, storage], { storage: "512 GB", ram: "16 GB" })).toBe("16 GB · 512 GB")
  })
  it("accepts a plain product with one version and no options", () => {
    expect(checkVariants([v({}, "50000")], [])).toMatchObject({ ok: true, variants: [{ label: "", price: 50000 }] })
    expect(checkVariants([v({}), v({})], []).ok).toBe(false)
  })
  it("needs every option filled and no two versions the same", () => {
    expect(checkVariants([v({ ram: "8 GB" })], [ram, storage]).ok).toBe(false)
    const same = checkVariants([v({ ram: "8 GB", storage: "256 GB" }), v({ ram: "8 gb", storage: "256 GB " })], [ram, storage])
    expect(same).toMatchObject({ ok: false })
    expect(checkVariants([v({ ram: "8 GB", storage: "256 GB" }), v({ ram: "16 GB", storage: "256 GB" })], [ram, storage]).ok).toBe(true)
  })
  it("reads an optional cost and rejects a bad one", () => {
    expect(checkVariants([{ ...v({}, "100"), cost: "60" }], [])).toMatchObject({ ok: true, variants: [{ price: 100, cost: 60 }] })
    expect(checkVariants([{ ...v({}, "100"), cost: "abc" }], [])).toEqual({ ok: false, message: "Version 1 has an invalid cost" })
  })
  it("reports a bad price against its version", () => {
    expect(checkVariants([v({}, "abc")], [])).toEqual({ ok: false, message: "Version 1 has an invalid price" })
  })
})

describe("checkSpecs", () => {
  const fields: ProductFieldDef[] = [
    { id: "1", key: "screen", label: "Screen size", type: "NUMBER", options: [], variantOption: false, productTypeId: "t" },
    { id: "2", key: "chip", label: "Chip", type: "TEXT", options: [], variantOption: false, productTypeId: "t" },
  ]
  it("keeps good answers and reports bad ones", () => {
    expect(checkSpecs(fields, { screen: "13.3", chip: "M1", other: "x" })).toEqual({ ok: true, values: { screen: 13.3, chip: "M1" } })
    expect(checkSpecs(fields, { screen: "big" }).ok).toBe(false)
  })
})

describe("priceSummary and the input schema", () => {
  const rupees = (n: number) => `₹${n}`
  it("shows one price, a range, or nothing", () => {
    expect(priceSummary([5, 5], rupees)).toBe("₹5")
    expect(priceSummary([5, null, 9], rupees)).toBe("₹5 – ₹9")
    expect(priceSummary([null], rupees)).toBeNull()
  })
  it("needs a name and at least one version", () => {
    expect(productInputSchema.safeParse({ name: " ", variants: [{}] }).success).toBe(false)
    expect(productInputSchema.safeParse({ name: "MacBook", variants: [] }).success).toBe(false)
    expect(productInputSchema.safeParse({ name: "MacBook", variants: [{}] }).success).toBe(true)
  })
})
