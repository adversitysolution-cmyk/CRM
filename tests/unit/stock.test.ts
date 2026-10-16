import { describe, expect, it } from "vitest"
import { planStockChange, stockStatus, summarizeStock } from "@/lib/stock"

describe("stockStatus", () => {
  it("is out at zero, low at or below the warning level, otherwise in stock", () => {
    expect(stockStatus(0, 2)).toBe("OUT")
    expect(stockStatus(1, 2)).toBe("LOW")
    expect(stockStatus(2, 2)).toBe("LOW")
    expect(stockStatus(3, 2)).toBe("IN_STOCK")
    expect(stockStatus(1, 0)).toBe("IN_STOCK")
  })
})

describe("summarizeStock", () => {
  it("totals the versions and notes ones that have run out", () => {
    expect(summarizeStock([5, 0, 3], 2)).toEqual({ total: 8, status: "IN_STOCK", outVersions: 1 })
    expect(summarizeStock([0, 0], 2)).toEqual({ total: 0, status: "OUT", outVersions: 0 })
    expect(summarizeStock([1], 2)).toEqual({ total: 1, status: "LOW", outVersions: 0 })
  })
})

describe("planStockChange", () => {
  it("adds when stock arrives and takes away when it is sold", () => {
    expect(planStockChange("RECEIVED", 5, 2)).toEqual({ ok: true, delta: 5, after: 7 })
    expect(planStockChange("SOLD", 2, 7)).toEqual({ ok: true, delta: -2, after: 5 })
    expect(planStockChange("RETURNED", 1, 0)).toEqual({ ok: true, delta: 1, after: 1 })
    expect(planStockChange("REMOVED", 1, 1)).toEqual({ ok: true, delta: -1, after: 0 })
  })
  it("refuses to sell more than there is", () => {
    expect(planStockChange("SOLD", 3, 2)).toEqual({ ok: false, message: "Only 2 in stock" })
    expect(planStockChange("SOLD", 1, 0)).toEqual({ ok: false, message: "There is none in stock" })
  })
  it("sets the count when it is corrected, up or down, including to zero", () => {
    expect(planStockChange("CORRECTION", 10, 4)).toEqual({ ok: true, delta: 6, after: 10 })
    expect(planStockChange("CORRECTION", 1, 4)).toEqual({ ok: true, delta: -3, after: 1 })
    expect(planStockChange("CORRECTION", 0, 4)).toEqual({ ok: true, delta: -4, after: 0 })
  })
  it("rejects fractions, negatives, zero movements and silly sizes", () => {
    for (const quantity of [1.5, -1, NaN, 2_000_000]) expect(planStockChange("RECEIVED", quantity, 0).ok, String(quantity)).toBe(false)
    expect(planStockChange("RECEIVED", 0, 0).ok).toBe(false)
    expect(planStockChange("RECEIVED", 1, 1_000_000).ok).toBe(false)
  })
})
