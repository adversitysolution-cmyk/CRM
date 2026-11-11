import { addDays } from "@/lib/timezone"
import { isWaiting } from "@/lib/interest"
import { saleProfit, saleRevenue } from "@/lib/sales"

export type SaleInput = {
  createdAt: Date
  productId: string
  productName: string
  quantity: number
  unitPrice: number | null
  unitCost: number | null
  leadId: string | null
  leadSource: string | null
  leadReceivedAt: Date | null
}

/** Income for every day from `from` to `to` (YYYY-MM-DD, inclusive), with zero for days with no sales so the line has no gaps. */
export function dailyIncome(sales: SaleInput[], from: string, to: string, dayOf: (date: Date) => string) {
  const totals = new Map<string, number>()
  for (const sale of sales) {
    const income = saleRevenue(sale)
    if (income !== null) totals.set(dayOf(sale.createdAt), (totals.get(dayOf(sale.createdAt)) ?? 0) + income)
  }
  const days: { date: string; income: number }[] = []
  for (let date = from, guard = 0; date <= to && guard < 400; date = addDays(date, 1), guard++) days.push({ date, income: totals.get(date) ?? 0 })
  return days
}

/** Products ranked by income. Profit is shown only when every priced sale of that product has a cost, so it is never a guess. */
export function topProducts(sales: SaleInput[]) {
  const map = new Map<string, { productId: string; name: string; units: number; income: number; profit: number; complete: boolean }>()
  for (const sale of sales) {
    const row = map.get(sale.productId) ?? { productId: sale.productId, name: sale.productName, units: 0, income: 0, profit: 0, complete: true }
    row.units += sale.quantity
    const income = saleRevenue(sale)
    if (income !== null) {
      row.income += income
      const gain = saleProfit(sale)
      if (gain === null) row.complete = false
      else row.profit += gain
    }
    map.set(sale.productId, row)
  }
  return [...map.values()].sort((a, b) => b.income - a.income || b.units - a.units).map((row) => ({ ...row, profit: row.complete ? row.profit : null }))
}

/** Income from customers who are in LeadHub, grouped by where they first came from. */
export function incomeBySource(sales: SaleInput[]) {
  const map = new Map<string, { source: string; income: number; sales: number; customers: Set<string> }>()
  for (const sale of sales) {
    if (!sale.leadId) continue
    const key = sale.leadSource ?? "Unknown"
    const row = map.get(key) ?? { source: key, income: 0, sales: 0, customers: new Set<string>() }
    row.income += saleRevenue(sale) ?? 0
    row.sales += 1
    row.customers.add(sale.leadId)
    map.set(key, row)
  }
  return [...map.values()].map((row) => ({ source: row.source, income: row.income, sales: row.sales, customers: row.customers.size })).sort((a, b) => b.income - a.income)
}

/** On average, how many days passed between a customer arriving and buying. Only customers in LeadHub, and never negative. */
export function averageDaysToBuy(sales: SaleInput[]): number | null {
  const gaps = sales.flatMap((sale) => (sale.leadId && sale.leadReceivedAt ? [Math.max(0, (sale.createdAt.getTime() - sale.leadReceivedAt.getTime()) / 86_400_000)] : []))
  return gaps.length ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length : null
}

export type DemandProduct = { name: string; variants: { id: string; stock: number }[] }

/** For each product: how many people asked, how many of them cannot buy it today, and what is in stock. Most waiting first. */
export function demandRows(interests: { productId: string; variantIds: string[] }[], products: Map<string, DemandProduct>) {
  const map = new Map<string, { productId: string; name: string; interested: number; waiting: number; stock: number }>()
  for (const interest of interests) {
    const product = products.get(interest.productId)
    if (!product) continue
    const row = map.get(interest.productId) ?? { productId: interest.productId, name: product.name, interested: 0, waiting: 0, stock: product.variants.reduce((sum, variant) => sum + variant.stock, 0) }
    row.interested += 1
    if (isWaiting(interest.variantIds, product.variants)) row.waiting += 1
    map.set(interest.productId, row)
  }
  return [...map.values()].sort((a, b) => b.waiting - a.waiting || b.interested - a.interested)
}

/** What is on the shelves: units, what they cost, what they would sell for, and how many versions are out or low. */
export function stockTotals(variants: { stock: number; price: number | null; cost: number | null; lowAt: number }[]) {
  let units = 0, atCost = 0, atPrice = 0, out = 0, low = 0, withoutCost = 0
  for (const variant of variants) {
    units += variant.stock
    if (variant.cost === null) {
      if (variant.stock > 0) withoutCost++
    } else atCost += variant.stock * variant.cost
    if (variant.price !== null) atPrice += variant.stock * variant.price
    if (variant.stock === 0) out++
    else if (variant.stock <= variant.lowAt) low++
  }
  return { units, atCost, atPrice, out, low, withoutCost }
}

export const percentOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0)
