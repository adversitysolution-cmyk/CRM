import { z } from "zod"
import { parseCustomValues, type CustomFieldDef } from "@/lib/custom-fields"

export const MAX_VARIANTS = 50
export const MAX_PRODUCT_IMAGES = 8
export const MAX_FIELDS_PER_TYPE = 20

/** A field of a product type. `variantOption` fields differ between versions (RAM, colour); the rest are the same for all. */
export type ProductFieldDef = CustomFieldDef & { variantOption: boolean; productTypeId: string | null }

export const variantInputSchema = z.object({
  id: z.string().optional(),
  optionValues: z.record(z.string().max(64), z.string().max(60)).default({}),
  sku: z.string().trim().max(60).default(""),
  price: z.union([z.string(), z.number()]).nullable().default(null),
  /** What one costs the company. Optional; with it, sales show their profit. */
  cost: z.union([z.string(), z.number()]).nullable().default(null),
  /** Stock to start a new version with. Ignored for versions that already exist; their stock changes through the stock log. */
  openingStock: z.union([z.string(), z.number()]).nullable().default(null),
})

export const productInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Enter the product name").max(120, "Keep the name under 120 characters"),
  typeId: z.string().nullable().default(null),
  lowStockAt: z.union([z.string(), z.number()]).default(2),
  description: z.string().trim().max(2000).default(""),
  productUrl: z.string().trim().max(500).default(""),
  warrantyMonths: z.union([z.string(), z.number()]).default(""),
  specValues: z.record(z.string().max(64), z.unknown()).default({}),
  variants: z.array(variantInputSchema).min(1, "Add at least one version").max(MAX_VARIANTS),
})
export type ProductInput = z.input<typeof productInputSchema>

/** "₹ 1,25,000" or "125000.5" to a number with two decimals; blank means no price yet. */
export function parsePrice(value: string | number | null | undefined): { ok: true; price: number | null } | { ok: false } {
  if (value === null || value === undefined) return { ok: true, price: null }
  const text = typeof value === "number" ? String(value) : value.replace(/[₹\s,]/g, "")
  if (text === "") return { ok: true, price: null }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { ok: false }
  const price = Number(text)
  return price > 999_999_999 ? { ok: false } : { ok: true, price }
}

/** A whole number from 0 up, from a form box; blank means 0. */
export function parseWholeNumber(value: string | number | null | undefined, max = 1_000_000): number | null {
  const text = value === null || value === undefined ? "" : String(value).trim()
  if (text === "") return 0
  if (!/^\d+$/.test(text)) return null
  const number = Number(text)
  return number <= max ? number : null
}

/** Only web links, so a product page can never be a script or a file path. */
export function cleanProductUrl(value: string): { ok: true; url: string | null } | { ok: false } {
  const text = value.trim()
  if (!text) return { ok: true, url: null }
  // A scheme other than http(s), such as javascript: or ftp://, is refused. "shop.com:8080" is a host and port, so it passes.
  if (/^(?!https?:)[a-z][a-z0-9+.-]*:(\/\/|[^0-9])/i.test(text)) return { ok: false }
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    return url.protocol === "https:" || url.protocol === "http:" ? { ok: true, url: url.toString() } : { ok: false }
  } catch {
    return { ok: false }
  }
}

/** "16 GB · 512 GB": the chosen options in the order the fields were set up. */
export function variantLabel(optionFields: Pick<ProductFieldDef, "key">[], optionValues: Record<string, string>) {
  return optionFields.map((field) => optionValues[field.key]?.trim()).filter(Boolean).join(" · ")
}

const same = (a: Record<string, string>, b: Record<string, string>, fields: Pick<ProductFieldDef, "key">[]) =>
  fields.every((field) => (a[field.key] ?? "").trim().toLowerCase() === (b[field.key] ?? "").trim().toLowerCase())

/**
 * Checks the versions of a product. When the type has options, every version needs them filled and no two may be the
 * same; a product with no options has exactly one version.
 */
export function checkVariants(
  variants: z.output<typeof variantInputSchema>[],
  optionFields: Pick<ProductFieldDef, "key" | "label">[],
): { ok: true; variants: { id?: string; optionValues: Record<string, string>; label: string; sku: string | null; price: number | null; cost: number | null; openingStock: number }[] } | { ok: false; message: string } {
  if (optionFields.length === 0 && variants.length > 1) return { ok: false, message: "This product has no options, so it can only have one version" }
  const out = []
  for (const [index, variant] of variants.entries()) {
    const optionValues: Record<string, string> = {}
    for (const field of optionFields) {
      const value = (variant.optionValues[field.key] ?? "").trim()
      if (!value) return { ok: false, message: `Fill in ${field.label} for version ${index + 1}` }
      optionValues[field.key] = value
    }
    const price = parsePrice(variant.price)
    if (!price.ok) return { ok: false, message: `Version ${index + 1} has an invalid price` }
    const cost = parsePrice(variant.cost)
    if (!cost.ok) return { ok: false, message: `Version ${index + 1} has an invalid cost` }
    const opening = parseWholeNumber(variant.openingStock)
    if (opening === null) return { ok: false, message: `Version ${index + 1} has an invalid starting stock` }
    out.push({ id: variant.id, optionValues, label: variantLabel(optionFields, optionValues), sku: variant.sku || null, price: price.price, cost: cost.price, openingStock: opening })
  }
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++)
      if (optionFields.length && same(out[i].optionValues, out[j].optionValues, optionFields)) return { ok: false, message: `Versions ${i + 1} and ${j + 1} have the same options` }
  return { ok: true, variants: out }
}

/** Checks the product-wide details against the type's fields (the ones that do not change between versions). */
export function checkSpecs(specFields: ProductFieldDef[], raw: Record<string, unknown>) {
  const result = parseCustomValues(specFields, raw)
  const first = Object.values(result.errors)[0]
  return first ? { ok: false as const, message: first } : { ok: true as const, values: result.values }
}

/** "₹ 60,000" for one price, "₹ 60,000 – ₹ 90,000" for a range, null when nothing has a price. */
export function priceSummary(prices: (number | null)[], format: (amount: number) => string) {
  const known = prices.filter((price): price is number => price !== null)
  if (known.length === 0) return null
  const low = Math.min(...known)
  const high = Math.max(...known)
  return low === high ? format(low) : `${format(low)} – ${format(high)}`
}
