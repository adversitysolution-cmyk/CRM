/**
 * The whole product is INR-only (business decision, not per-org configurable
 * — see Payment.currency/Quotation.currency, which still store a currency
 * string but are no longer read for display). Indian number grouping
 * (1,00,000) comes from the "en-IN" locale, not from the currency code alone.
 */
export function formatINR(amount: number, options?: Intl.NumberFormatOptions): string {
  return amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    ...options,
  })
}
