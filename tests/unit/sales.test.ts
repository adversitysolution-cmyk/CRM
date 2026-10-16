import { describe, expect, it } from "vitest"
import { saleProfit, saleRevenue, summarizeSales } from "@/lib/sales"

describe("a single sale", () => {
  it("multiplies quantity by price, and keeps the difference from cost as profit", () => {
    expect(saleRevenue({ quantity: 3, unitPrice: 42000 })).toBe(126000)
    expect(saleProfit({ quantity: 3, unitPrice: 42000, unitCost: 30000 })).toBe(36000)
    expect(saleProfit({ quantity: 1, unitPrice: 20000, unitCost: 25000 })).toBe(-5000)
  })
  it("has no money value or no profit when the price or cost is missing", () => {
    expect(saleRevenue({ quantity: 2, unitPrice: null })).toBeNull()
    expect(saleProfit({ quantity: 2, unitPrice: 100, unitCost: null })).toBeNull()
    expect(saleProfit({ quantity: 2, unitPrice: null, unitCost: 50 })).toBeNull()
  })
})

describe("summarizeSales", () => {
  it("splits income between LeadHub customers and everyone else", () => {
    const result = summarizeSales([
      { quantity: 1, unitPrice: 58000, unitCost: 45000, fromCrm: true },
      { quantity: 10, unitPrice: 28000, unitCost: 22000, fromCrm: false },
      { quantity: 2, unitPrice: 1500, unitCost: null, fromCrm: false },
    ])
    expect(result.units).toBe(13)
    expect(result.revenue).toBe(58000 + 280000 + 3000)
    expect(result.crmRevenue).toBe(58000)
    expect(result.otherRevenue).toBe(283000)
    expect(result.profit).toBe(13000 + 60000)
    expect(result.withoutCost).toBe(1)
    expect(result.profitIsComplete).toBe(false)
  })
  it("counts sales with no price separately instead of treating them as zero", () => {
    const result = summarizeSales([{ quantity: 4, unitPrice: null, unitCost: null, fromCrm: false }])
    expect(result).toMatchObject({ units: 4, revenue: 0, unpriced: 1, profitIsComplete: false })
  })
  it("is complete when every sale has a price and a cost", () => {
    expect(summarizeSales([{ quantity: 1, unitPrice: 10, unitCost: 4, fromCrm: true }]).profitIsComplete).toBe(true)
    expect(summarizeSales([]).profitIsComplete).toBe(true)
  })
})
