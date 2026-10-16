export type SaleRow = { quantity: number; unitPrice: number | null; unitCost: number | null; fromCrm: boolean }

/** Money in: quantity times the price of one. Empty when no price was entered. */
export const saleRevenue = (sale: Pick<SaleRow, "quantity" | "unitPrice">) => (sale.unitPrice === null ? null : sale.quantity * sale.unitPrice)

/** Money kept: income minus what they cost. Empty unless both the price and the cost are known. */
export const saleProfit = (sale: Pick<SaleRow, "quantity" | "unitPrice" | "unitCost">) =>
  sale.unitPrice === null || sale.unitCost === null ? null : sale.quantity * (sale.unitPrice - sale.unitCost)

/**
 * Totals for a list of sales. Income is split into what came from customers in LeadHub and everything else, so you can see
 * how much the CRM is worth. Profit counts only sales whose cost is known, and says so, rather than guessing the rest.
 */
export function summarizeSales(sales: SaleRow[]) {
  let revenue = 0
  let crmRevenue = 0
  let profit = 0
  let units = 0
  let unpriced = 0
  let withoutCost = 0
  for (const sale of sales) {
    units += sale.quantity
    const income = saleRevenue(sale)
    if (income === null) {
      unpriced++
      continue
    }
    revenue += income
    if (sale.fromCrm) crmRevenue += income
    const gain = saleProfit(sale)
    if (gain === null) withoutCost++
    else profit += gain
  }
  return { units, revenue, crmRevenue, otherRevenue: revenue - crmRevenue, profit, unpriced, withoutCost, profitIsComplete: withoutCost === 0 && unpriced === 0 }
}
