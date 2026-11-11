import { cleanProductUrl, parsePrice, parseWholeNumber } from "@/lib/product"
import { cleanNumberText, guessDetailType } from "@/lib/lead-import"
import type { CustomFieldTypeName } from "@/lib/custom-fields"

export const MAX_PRODUCT_IMPORT_ROWS = 5000
/** Product rows do more work each than customer rows, so fewer go in one request. */
export const PRODUCT_IMPORT_CHUNK = 60

export type ProductColumn = "skip" | "name" | "type" | "description" | "url" | "price" | "sku" | "stock" | "lowStock" | "option" | "detail"
export type ImportAction = "add" | "update" | "both"
export type MatchBy = "sku" | "name"
export type StockMode = "set" | "add"

export type ProductImportSettings = {
  action: ImportAction
  matchBy: MatchBy
  /** "set" makes the count equal the file's number; "add" adds the file's number to what is on hand. */
  stockMode: StockMode
  /** Blank cells leave existing values as they are, instead of clearing them. */
  keepBlanks: boolean
  /** The type to use for rows that have no type of their own. */
  fixedType: string | null
  /** Kind of answer for each column that becomes a new detail, keyed by its heading. */
  detailKinds: Record<string, CustomFieldTypeName>
}

/** One row of the file after mapping. Option and detail answers are keyed by the column heading. */
export type ProductRecord = {
  name: string
  type: string
  description: string
  url: string
  price: string
  sku: string
  stock: string
  lowStock: string
  options: Record<string, string>
  details: Record<string, string>
}

const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "")
const HEADINGS: Record<Exclude<ProductColumn, "skip" | "detail">, string[]> = {
  name: ["productname", "name", "product", "title", "itemname", "item", "model"],
  type: ["type", "producttype", "category", "kind"],
  description: ["description", "about", "summary"],
  url: ["url", "link", "producturl", "productlink", "website", "weblink"],
  price: ["price", "unitprice", "sellingprice", "saleprice", "mrp", "rate", "amount"],
  sku: ["sku", "skucode", "productcode", "itemcode", "code", "partnumber"],
  stock: ["stock", "quantity", "qty", "stockonhand", "onhand", "inventory", "available", "instock"],
  lowStock: ["lowstock", "lowstockalert", "reorderlevel", "minstock", "minimumstock"],
  option: ["ram", "memory", "storage", "ssd", "hdd", "colour", "color", "size", "capacity", "processor", "cpu", "condition", "grade", "model year"].map(norm),
}

/** Best guess for what each column is, from its heading. Each standard field is used for one column only. */
export function guessProductColumns(headers: string[]): ProductColumn[] {
  const used = new Set<string>()
  return headers.map((header) => {
    const key = norm(header)
    if (!key) return "skip"
    // Headings like "Option 1" or "Detail: Material" say what they are.
    if (key.startsWith("option")) return "option"
    if (key.startsWith("detail") && key !== "details") return "detail"
    for (const target of Object.keys(HEADINGS) as (keyof typeof HEADINGS)[]) {
      if (!HEADINGS[target].includes(key)) continue
      if (target === "option") return "option"
      if (used.has(target)) return "skip"
      used.add(target)
      return target
    }
    return "skip"
  })
}

/** Builds the records to send. Rows with nothing in any mapped column are left out; `lines` is where each came from in the file. */
export function buildProductRecords(rows: string[][], targets: ProductColumn[], headers: string[]) {
  const records: ProductRecord[] = []
  const lines: number[] = []
  for (const [rowIndex, row] of rows.entries()) {
    const record: ProductRecord = { name: "", type: "", description: "", url: "", price: "", sku: "", stock: "", lowStock: "", options: {}, details: {} }
    let any = false
    targets.forEach((target, column) => {
      const value = (row[column] ?? "").trim()
      if (!value || target === "skip") return
      any = true
      if (target === "option") record.options[headers[column]] = value
      else if (target === "detail") record.details[headers[column]] = value
      else record[target] = value
    })
    if (any) {
      records.push(record)
      lines.push(rowIndex + 2)
    }
  }
  return { records, lines }
}

/** For a column that becomes a new detail: Number, Date or Text, from its values. */
export function guessProductDetailKind(values: string[]): CustomFieldTypeName {
  return guessDetailType(values)
}

export type CheckedProductRecord =
  | {
      ok: true
      name: string
      type: string | null
      description: string | null
      url: string | null
      price: number | null
      sku: string | null
      stock: number | null
      lowStock: number | null
      options: { label: string; value: string }[]
      details: { label: string; value: string }[]
    }
  | { ok: false; reason: string }

/** Checks one row the same way the product form does, and says what is wrong in words a person can fix. */
export function checkProductRecord(record: ProductRecord): CheckedProductRecord {
  const name = record.name.trim()
  if (!name) return { ok: false, reason: "No product name" }
  if (name.length > 120) return { ok: false, reason: "Product name is over 120 characters" }
  const price = parsePrice(cleanNumberText(record.price))
  if (!price.ok) return { ok: false, reason: `Price "${record.price.trim().slice(0, 20)}" is not valid` }
  const hasStock = record.stock.trim() !== ""
  const stock = hasStock ? parseWholeNumber(cleanNumberText(record.stock).replace(/,/g, "")) : null
  if (hasStock && stock === null) return { ok: false, reason: `Stock "${record.stock.trim().slice(0, 20)}" must be a whole number` }
  const hasLow = record.lowStock.trim() !== ""
  const lowStock = hasLow ? parseWholeNumber(record.lowStock, 100_000) : null
  if (hasLow && lowStock === null) return { ok: false, reason: `Low stock level "${record.lowStock.trim().slice(0, 20)}" must be a whole number` }
  const url = cleanProductUrl(record.url)
  if (!url.ok) return { ok: false, reason: "The product link must start with http:// or https://" }
  const options = Object.entries(record.options).map(([label, value]) => ({ label: label.trim().slice(0, 60), value: value.trim() })).filter((item) => item.label && item.value)
  if (options.some((item) => item.value.length > 60)) return { ok: false, reason: "An option value is over 60 characters" }
  return {
    ok: true,
    name,
    type: record.type.trim().slice(0, 60) || null,
    description: record.description.trim().slice(0, 2000) || null,
    url: url.url,
    price: price.price,
    sku: record.sku.trim().slice(0, 60) || null,
    stock,
    lowStock,
    options,
    details: Object.entries(record.details).map(([label, value]) => ({ label: label.trim().slice(0, 60), value: value.trim() })).filter((item) => item.label && item.value),
  }
}

/** Identifies the item a row is about, for spotting a row that appears twice in one file. */
export function productRowKey(row: Extract<CheckedProductRecord, { ok: true }>, matchBy: MatchBy): string | null {
  if (matchBy === "sku") return row.sku ? `sku:${row.sku.toLowerCase()}` : null
  const options = [...row.options].sort((a, b) => a.label.localeCompare(b.label)).map((item) => `${item.label.toLowerCase()}=${item.value.toLowerCase()}`)
  return `name:${row.name.toLowerCase()}|${options.join("|")}`
}
