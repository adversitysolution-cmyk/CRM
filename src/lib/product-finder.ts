import { z } from "zod"

export type FinderField = { key: string; label: string; kind: "option" | "spec" }
export type FinderVariant = { id: string; label: string; optionValues: Record<string, string>; stock: number; price: number | null }
export type FinderProduct = { id: string; name: string; productUrl: string | null; typeId: string | null; specValues: Record<string, unknown>; variants: FinderVariant[]; imageFileId: string | null }
export type FinderQuestion = FinderField & { values: string[] }
export type FinderType = { id: string; name: string; questions: FinderQuestion[] }
export type EnquiryOutcomeName = "IN_STOCK" | "OUT_OF_STOCK" | "NOT_IN_CATALOGUE"

const norm = (value: unknown) => String(value ?? "").trim().toLowerCase()
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })

function specValuesOf(product: FinderProduct, key: string): string[] {
  const value = product.specValues[key]
  if (value === undefined || value === null || value === "") return []
  return (Array.isArray(value) ? value : [value]).map((item) => String(item).trim()).filter(Boolean)
}

/**
 * What the form asks. Only product types that have something to sell are offered, and each question lists only the answers that
 * really exist in the catalogue, so a customer picks from what you stock rather than guessing at spellings.
 */
export function buildQuestionnaire(types: { id: string; name: string }[], fieldsByType: Map<string, FinderField[]>, products: FinderProduct[]): FinderType[] {
  const out: FinderType[] = []
  for (const type of types) {
    const ofType = products.filter((product) => product.typeId === type.id && product.variants.length > 0)
    if (ofType.length === 0) continue
    const questions: FinderQuestion[] = []
    for (const field of fieldsByType.get(type.id) ?? []) {
      const seen = new Map<string, string>()
      for (const product of ofType) {
        const values = field.kind === "option" ? product.variants.map((variant) => variant.optionValues[field.key]).filter(Boolean) : specValuesOf(product, field.key)
        for (const value of values) if (!seen.has(norm(value))) seen.set(norm(value), value)
      }
      if (seen.size > 0) questions.push({ ...field, values: [...seen.values()].sort(natural) })
    }
    out.push({ id: type.id, name: type.name, questions })
  }
  return out
}

export type FinderMatch = { product: FinderProduct; variants: FinderVariant[] }

/** Which products fit what the customer chose. An empty answer means "no preference". Nothing is guessed: a product with no recorded value for something asked about does not match. */
export function matchProducts(products: FinderProduct[], fields: FinderField[], selections: Record<string, string>) {
  const wanted = fields.flatMap((field) => (selections[field.key]?.trim() ? [{ field, value: norm(selections[field.key]) }] : []))
  const inStock: FinderMatch[] = []
  const outOfStock: FinderMatch[] = []
  for (const product of products) {
    const specOk = wanted.filter((item) => item.field.kind === "spec").every((item) => specValuesOf(product, item.field.key).some((value) => norm(value) === item.value))
    if (!specOk) continue
    const options = wanted.filter((item) => item.field.kind === "option")
    const fitting = product.variants.filter((variant) => options.every((item) => norm(variant.optionValues[item.field.key]) === item.value))
    if (fitting.length === 0) continue
    const available = fitting.filter((variant) => variant.stock > 0)
    if (available.length) inStock.push({ product, variants: available })
    else outOfStock.push({ product, variants: fitting })
  }
  const outcome: EnquiryOutcomeName = inStock.length ? "IN_STOCK" : outOfStock.length ? "OUT_OF_STOCK" : "NOT_IN_CATALOGUE"
  return { outcome, inStock, outOfStock }
}

/** The request in one line, for lists and for grouping demand: "Laptop: RAM 16 GB, Chip Apple M1". */
export function describeWant(typeName: string | null, fields: FinderField[], selections: Record<string, string>, other = "") {
  const parts = fields.flatMap((field) => (selections[field.key]?.trim() ? [`${field.label} ${selections[field.key].trim()}`] : []))
  const text = [typeName ?? "Any product", parts.length ? parts.join(", ") : "no preference"].join(": ")
  return other.trim() ? `${text} (${other.trim()})` : text
}

export const finderSubmissionSchema = z.object({
  typeId: z.string().min(1).max(64),
  selections: z.record(z.string().max(64), z.string().max(80)).default({}),
  other: z.string().trim().max(300).default(""),
  name: z.string().trim().max(120).default(""),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  phone: z.string().trim().max(30).default(""),
  consent: z.literal(true, { message: "Please tick the box so we can email you" }),
  website: z.string().max(200).optional(),
})
export type FinderSubmission = z.infer<typeof finderSubmissionSchema>
