import { describe, expect, it } from "vitest"
import { averageDaysToBuy, dailyIncome, demandRows, incomeBySource, percentOf, stockTotals, topProducts, type SaleInput } from "@/lib/insights"

const sale = (patch: Partial<SaleInput> = {}): SaleInput => ({ createdAt: new Date("2026-10-10T08:00:00Z"), productId: "p1", productName: "MacBook", quantity: 1, unitPrice: 50000, unitCost: 40000, leadId: null, leadSource: null, leadReceivedAt: null, ...patch })
const dayOf = (date: Date) => date.toISOString().slice(0, 10)

describe("dailyIncome", () => {
  it("adds up each day and fills the quiet days with zero", () => {
    const days = dailyIncome([sale(), sale({ quantity: 2 }), sale({ createdAt: new Date("2026-10-12T08:00:00Z"), unitPrice: 1000 })], "2026-10-09", "2026-10-13", dayOf)
    expect(days.map((d) => d.income)).toEqual([0, 150000, 0, 1000, 0])
    expect(days[0].date).toBe("2026-10-09")
  })
  it("skips sales that have no price", () => {
    expect(dailyIncome([sale({ unitPrice: null })], "2026-10-10", "2026-10-10", dayOf)[0].income).toBe(0)
  })
})

describe("topProducts", () => {
  it("ranks by income and shows profit only when every cost is known", () => {
    const rows = topProducts([sale(), sale({ productId: "p2", productName: "Bag", unitPrice: 1500, unitCost: null, quantity: 4 }), sale({ productId: "p3", productName: "Dell", unitPrice: 20000, unitCost: 15000, quantity: 1 })])
    expect(rows.map((row) => row.name)).toEqual(["MacBook", "Dell", "Bag"])
    expect(rows[0]).toMatchObject({ units: 1, income: 50000, profit: 10000 })
    expect(rows[2].profit).toBeNull()
  })
})

describe("incomeBySource and averageDaysToBuy", () => {
  const crm = [
    sale({ leadId: "a", leadSource: "Website form", leadReceivedAt: new Date("2026-10-08T08:00:00Z") }),
    sale({ leadId: "a", leadSource: "Website form", unitPrice: 10000, leadReceivedAt: new Date("2026-10-08T08:00:00Z") }),
    sale({ leadId: "b", leadSource: "Meta Ads", leadReceivedAt: new Date("2026-10-09T08:00:00Z") }),
    sale(),
  ]
  it("groups only customers who are in LeadHub", () => {
    const rows = incomeBySource(crm)
    expect(rows).toEqual([{ source: "Website form", income: 60000, sales: 2, customers: 1 }, { source: "Meta Ads", income: 50000, sales: 1, customers: 1 }])
  })
  it("averages the days from arriving to buying", () => {
    expect(averageDaysToBuy(crm)).toBeCloseTo((2 + 2 + 1) / 3, 5)
    expect(averageDaysToBuy([sale()])).toBeNull()
  })
})

describe("demandRows", () => {
  const products = new Map([["p1", { name: "MacBook", variants: [{ id: "a", stock: 0 }, { id: "b", stock: 3 }] }], ["p2", { name: "Dell", variants: [{ id: "c", stock: 0 }] }]])
  it("counts who is interested and who cannot buy it today, most waiting first", () => {
    const rows = demandRows([{ productId: "p1", variantIds: ["a"] }, { productId: "p1", variantIds: [] }, { productId: "p2", variantIds: [] }, { productId: "p2", variantIds: [] }, { productId: "gone", variantIds: [] }], products)
    expect(rows).toEqual([
      { productId: "p2", name: "Dell", interested: 2, waiting: 2, stock: 0 },
      { productId: "p1", name: "MacBook", interested: 2, waiting: 1, stock: 3 },
    ])
  })
})

describe("stockTotals", () => {
  it("adds up units and value, and counts out and low versions", () => {
    const totals = stockTotals([
      { stock: 5, price: 100, cost: 60, lowAt: 2 },
      { stock: 2, price: 200, cost: null, lowAt: 2 },
      { stock: 0, price: 50, cost: 30, lowAt: 2 },
    ])
    expect(totals).toEqual({ units: 7, atCost: 300, atPrice: 900, out: 1, low: 1, withoutCost: 1 })
  })
})

describe("percentOf", () => {
  it("rounds to one decimal and never divides by zero", () => {
    expect(percentOf(1, 3)).toBe(33.3)
    expect(percentOf(5, 0)).toBe(0)
  })
})
