import { describe, expect, it } from "vitest"
import { buildProductRecords, checkProductRecord, guessProductColumns, productRowKey, type ProductRecord } from "@/lib/product-import"

const blank: ProductRecord = { name: "", type: "", description: "", url: "", price: "", sku: "", stock: "", lowStock: "", options: {}, details: {} }

describe("guessProductColumns", () => {
  it("recognises common headings and treats RAM or colour as options", () => {
    expect(guessProductColumns(["Product Name", "Category", "RAM", "SSD", "Colour", "Unit Price", "SKU Code", "Qty", "Warehouse"])).toEqual(["name", "type", "option", "option", "option", "price", "sku", "stock", "skip"])
  })
  it("reads headings that say what they are, such as the sample file's Option 1", () => {
    expect(guessProductColumns(["Product Name", "Type", "Option 1", "Option 2", "SKU", "Price", "Stock", "Detail Material"])).toEqual(["name", "type", "option", "option", "sku", "price", "stock", "detail"])
  })
  it("uses each standard field for one column only", () => {
    expect(guessProductColumns(["Name", "Product Name"])).toEqual(["name", "skip"])
  })
})

describe("buildProductRecords", () => {
  it("maps columns, keeps heading names for options and details, and tracks file lines", () => {
    const headers = ["Name", "RAM", "Chip", "Price", "Ignore"]
    const rows = [["MacBook", "8 GB", "M1", "42000", "x"], ["", "", "", "", ""], ["MacBook", "16 GB", "", "58000", ""]]
    const { records, lines } = buildProductRecords(rows, ["name", "option", "detail", "price", "skip"], headers)
    expect(lines).toEqual([2, 4])
    expect(records[0]).toMatchObject({ name: "MacBook", options: { RAM: "8 GB" }, details: { Chip: "M1" }, price: "42000" })
    expect(records[1].options).toEqual({ RAM: "16 GB" })
  })
})

describe("checkProductRecord", () => {
  it("accepts a good row and cleans the numbers", () => {
    const result = checkProductRecord({ ...blank, name: " MacBook ", price: "₹ 42,000", stock: "5", lowStock: "2", options: { RAM: "8 GB", Storage: " " }, url: "shop.example.com/m" })
    expect(result).toMatchObject({ ok: true, name: "MacBook", price: 42000, stock: 5, lowStock: 2, url: "https://shop.example.com/m", options: [{ label: "RAM", value: "8 GB" }] })
  })
  it("keeps blank stock and price as nothing, not zero", () => {
    expect(checkProductRecord({ ...blank, name: "Bag" })).toMatchObject({ ok: true, price: null, stock: null })
  })
  it("says what is wrong", () => {
    expect(checkProductRecord({ ...blank, price: "5" })).toEqual({ ok: false, reason: "No product name" })
    expect(checkProductRecord({ ...blank, name: "A", price: "abc" })).toMatchObject({ ok: false })
    expect(checkProductRecord({ ...blank, name: "A", stock: "2.5" })).toMatchObject({ ok: false })
    expect(checkProductRecord({ ...blank, name: "A", stock: "-1" })).toMatchObject({ ok: false })
    expect(checkProductRecord({ ...blank, name: "A", url: "javascript:alert(1)" })).toMatchObject({ ok: false })
  })
})

describe("productRowKey", () => {
  const row = (record: Partial<ProductRecord>) => {
    const checked = checkProductRecord({ ...blank, name: "MacBook", ...record })
    if (!checked.ok) throw new Error("bad row")
    return checked
  }
  it("matches the same version however it is typed", () => {
    expect(productRowKey(row({ options: { RAM: "8 GB", Storage: "256 GB" } }), "name")).toBe(productRowKey(row({ name: "macbook", options: { Storage: "256 gb", RAM: "8 gb" } }), "name"))
    expect(productRowKey(row({ options: { RAM: "8 GB" } }), "name")).not.toBe(productRowKey(row({ options: { RAM: "16 GB" } }), "name"))
  })
  it("uses the SKU when matching by SKU, and nothing when it is missing", () => {
    expect(productRowKey(row({ sku: "ABC-1" }), "sku")).toBe("sku:abc-1")
    expect(productRowKey(row({}), "sku")).toBeNull()
  })
})
