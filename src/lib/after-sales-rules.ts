import type { PurchaseTokens } from "@/lib/journeys/whatsapp-rules"

/** The day a warranty ends: the purchase date plus whole months, ending on the last day of a shorter month rather than spilling into the next. */
export function warrantyEnd(boughtAt: Date, months: number | null | undefined): Date | null {
  if (!months || months < 1 || months > 120) return null
  const year = boughtAt.getUTCFullYear()
  const month = boughtAt.getUTCMonth() + months
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month, Math.min(boughtAt.getUTCDate(), lastDay), boughtAt.getUTCHours(), boughtAt.getUTCMinutes(), boughtAt.getUTCSeconds()))
}

export function formatDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(date)
}

type SaleLike = { productName: string; variantLabel: string; unitPrice: { toString(): string } | null; createdAt: Date; warrantyUntil: Date | null }

/** What the {product}, {price} and other after-sales tokens say for one sale. A price that was never entered is left out, not shown as zero. */
export function purchaseTokensFor(sale: SaleLike, options: { timeZone: string; receiptLink: string | null; reviewUrl: string | null }): PurchaseTokens {
  const price = sale.unitPrice === null ? null : Number(sale.unitPrice.toString())
  return {
    product: sale.productName,
    version: sale.variantLabel || null,
    price: price === null || !Number.isFinite(price) ? null : `₹${price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,
    date: formatDay(sale.createdAt, options.timeZone),
    warrantyUntil: sale.warrantyUntil ? formatDay(sale.warrantyUntil, options.timeZone) : null,
    receiptLink: options.receiptLink,
    reviewLink: options.reviewUrl,
  }
}

/** A review link must be a web address people can open. */
export function cleanReviewUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  try {
    const url = new URL(text)
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null
  } catch {
    return null
  }
}
