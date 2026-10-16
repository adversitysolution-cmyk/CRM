import { z } from "zod"

export const MAX_INTERESTS_PER_LEAD = 10

export const interestChoicesSchema = z.array(z.object({ productId: z.string().min(1), variantIds: z.array(z.string()).max(100) })).max(MAX_INTERESTS_PER_LEAD)

export type InterestChoice = { productId: string; variantIds: string[] }

/** A customer is waiting when every version they would buy is sold out. No versions chosen means any version will do. */
export function isWaiting(wantedVariantIds: string[], variants: { id: string; stock: number }[]) {
  if (variants.length === 0) return false
  const pool = wantedVariantIds.length ? variants.filter((variant) => wantedVariantIds.includes(variant.id)) : variants
  // If every version they asked for has since been removed, treat it as "any version".
  const candidates = pool.length ? pool : variants
  return candidates.every((variant) => variant.stock <= 0)
}

/** Splits a cell such as "MacBook Air; Dell Latitude" into the names or codes in it. */
export function parseInterestCell(text: string, max = 5): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of text.split(/[;|\n]/)) {
    const item = part.trim().slice(0, 120)
    const key = item.toLowerCase()
    if (!item || seen.has(key)) continue
    seen.add(key)
    out.push(item)
    if (out.length >= max) break
  }
  return out
}

/** Keeps one choice per product, and only versions that belong to that product. */
export function cleanChoices(choices: InterestChoice[], allowed: Map<string, Set<string>>): InterestChoice[] {
  const byProduct = new Map<string, InterestChoice>()
  for (const choice of choices) {
    const versions = allowed.get(choice.productId)
    if (!versions) continue
    const wanted = [...new Set(choice.variantIds.filter((id) => versions.has(id)))]
    // Choosing every version is the same as "any version".
    byProduct.set(choice.productId, { productId: choice.productId, variantIds: wanted.length === versions.size ? [] : wanted })
  }
  return [...byProduct.values()]
}
