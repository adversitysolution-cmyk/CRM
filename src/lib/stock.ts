export type StockStatus = "IN_STOCK" | "LOW" | "OUT"
export type StockReasonName = "OPENING" | "RECEIVED" | "SOLD" | "RETURNED" | "REMOVED" | "CORRECTION"

export const MAX_STOCK = 1_000_000
export const DEFAULT_LOW_STOCK = 2

/** What each reason means for the count: +1 adds, -1 takes away, 0 sets the count to the number given. */
export const STOCK_REASONS: Record<StockReasonName, { label: string; sign: 1 | -1 | 0 }> = {
  OPENING: { label: "Opening stock", sign: 1 },
  RECEIVED: { label: "Received", sign: 1 },
  SOLD: { label: "Sold", sign: -1 },
  RETURNED: { label: "Returned", sign: 1 },
  REMOVED: { label: "Damaged or lost", sign: -1 },
  CORRECTION: { label: "Count corrected", sign: 0 },
}

export function stockStatus(stock: number, lowAt: number): StockStatus {
  if (stock <= 0) return "OUT"
  return stock <= lowAt ? "LOW" : "IN_STOCK"
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = { IN_STOCK: "In stock", LOW: "Low", OUT: "Out of stock" }

/** One line for a product: the total, its status, and how many versions have run out while others are still available. */
export function summarizeStock(stocks: number[], lowAt: number) {
  const total = stocks.reduce((sum, stock) => sum + stock, 0)
  const outVersions = stocks.length > 1 && total > 0 ? stocks.filter((stock) => stock <= 0).length : 0
  return { total, status: stockStatus(total, lowAt), outVersions }
}

/** Works out what a change does to the count, or why it cannot be made. Whole numbers only; stock never goes below zero. */
export function planStockChange(
  reason: StockReasonName,
  quantity: number,
  current: number,
): { ok: true; delta: number; after: number } | { ok: false; message: string } {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_STOCK) return { ok: false, message: "Enter a whole number" }
  const { sign } = STOCK_REASONS[reason]
  if (sign === 0) return { ok: true, delta: quantity - current, after: quantity }
  if (quantity < 1) return { ok: false, message: "Enter at least 1" }
  const after = current + sign * quantity
  if (after < 0) return { ok: false, message: current === 0 ? "There is none in stock" : `Only ${current} in stock` }
  if (after > MAX_STOCK) return { ok: false, message: "That is more than can be tracked" }
  return { ok: true, delta: sign * quantity, after }
}
