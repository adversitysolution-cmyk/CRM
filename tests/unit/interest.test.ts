import { describe, expect, it } from "vitest"
import { cleanChoices, isWaiting, parseInterestCell } from "@/lib/interest"

describe("isWaiting", () => {
  const variants = [{ id: "a", stock: 0 }, { id: "b", stock: 3 }]
  it("waits only when every wanted version is sold out", () => {
    expect(isWaiting(["a"], variants)).toBe(true)
    expect(isWaiting(["b"], variants)).toBe(false)
    expect(isWaiting(["a", "b"], variants)).toBe(false)
  })
  it("treats no choice as any version", () => {
    expect(isWaiting([], variants)).toBe(false)
    expect(isWaiting([], [{ id: "a", stock: 0 }, { id: "b", stock: 0 }])).toBe(true)
  })
  it("falls back to any version when the wanted ones no longer exist, and never waits for nothing", () => {
    expect(isWaiting(["gone"], variants)).toBe(false)
    expect(isWaiting([], [])).toBe(false)
  })
})

describe("parseInterestCell", () => {
  it("splits, trims, de-duplicates and caps", () => {
    expect(parseInterestCell(" MacBook ; dell|MACBOOK ;; ")).toEqual(["MacBook", "dell"])
    expect(parseInterestCell("a;b;c;d;e;f;g")).toHaveLength(5)
    expect(parseInterestCell("")).toEqual([])
  })
})

describe("cleanChoices", () => {
  const allowed = new Map([["p1", new Set(["a", "b"])], ["p2", new Set(["c"])]])
  it("drops unknown products and versions, keeps one choice per product", () => {
    expect(cleanChoices([{ productId: "p1", variantIds: ["a", "zzz"] }, { productId: "nope", variantIds: [] }, { productId: "p1", variantIds: ["b"] }], allowed)).toEqual([{ productId: "p1", variantIds: ["b"] }])
  })
  it("treats choosing every version as any version", () => {
    expect(cleanChoices([{ productId: "p1", variantIds: ["a", "b"] }], allowed)).toEqual([{ productId: "p1", variantIds: [] }])
    expect(cleanChoices([{ productId: "p2", variantIds: ["c"] }], allowed)).toEqual([{ productId: "p2", variantIds: [] }])
  })
})
