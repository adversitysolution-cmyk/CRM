import { describe, expect, it } from "vitest"
import { buildQuestionnaire, describeWant, finderSubmissionSchema, matchProducts, type FinderField, type FinderProduct } from "@/lib/product-finder"

const fields: FinderField[] = [
  { key: "chip", label: "Chip", kind: "spec" },
  { key: "ram", label: "RAM", kind: "option" },
  { key: "storage", label: "Storage", kind: "option" },
]
const variant = (id: string, ram: string, storage: string, stock: number) => ({ id, label: `${ram} · ${storage}`, optionValues: { ram, storage }, stock, price: 50000 })
const products: FinderProduct[] = [
  { id: "mac", name: "MacBook Air", productUrl: "https://shop.example/mac", typeId: "laptop", specValues: { chip: "Apple M1" }, imageFileId: null, variants: [variant("m1", "8 GB", "256 GB", 3), variant("m2", "16 GB", "512 GB", 0)] },
  { id: "dell", name: "Dell Latitude", productUrl: null, typeId: "laptop", specValues: { chip: "Intel i5" }, imageFileId: null, variants: [variant("d1", "16 GB", "512 GB", 0)] },
  { id: "bag", name: "Bag", productUrl: null, typeId: null, specValues: {}, imageFileId: null, variants: [{ id: "b1", label: "", optionValues: {}, stock: 9, price: 1000 }] },
]

describe("buildQuestionnaire", () => {
  const sheet = buildQuestionnaire([{ id: "laptop", name: "Laptop" }, { id: "sofa", name: "Sofa" }], new Map([["laptop", fields]]), products)
  it("offers only types that have products", () => {
    expect(sheet.map((type) => type.name)).toEqual(["Laptop"])
  })
  it("lists only answers that exist in the catalogue, once each, in natural order", () => {
    const byKey = Object.fromEntries(sheet[0].questions.map((q) => [q.key, q.values]))
    expect(byKey.ram).toEqual(["8 GB", "16 GB"])
    expect(byKey.chip).toEqual(["Apple M1", "Intel i5"])
    expect(byKey.storage).toEqual(["256 GB", "512 GB"])
  })
})

describe("matchProducts", () => {
  const laptops = products.filter((p) => p.typeId === "laptop")
  it("finds what is in stock and says so", () => {
    const result = matchProducts(laptops, fields, { chip: "apple m1", ram: "8 GB" })
    expect(result.outcome).toBe("IN_STOCK")
    expect(result.inStock.map((m) => m.product.id)).toEqual(["mac"])
    expect(result.inStock[0].variants.map((v) => v.id)).toEqual(["m1"])
  })
  it("says out of stock when it exists but none is left", () => {
    const result = matchProducts(laptops, fields, { ram: "16 GB", storage: "512 GB" })
    expect(result.outcome).toBe("OUT_OF_STOCK")
    expect(result.outOfStock.map((m) => m.product.id).sort()).toEqual(["dell", "mac"])
  })
  it("says not in the catalogue when nothing fits, including something typed that is not listed", () => {
    expect(matchProducts(laptops, fields, { ram: "32 GB" }).outcome).toBe("NOT_IN_CATALOGUE")
    expect(matchProducts(laptops, fields, { chip: "Ryzen 9" }).outcome).toBe("NOT_IN_CATALOGUE")
  })
  it("treats no choices as no preference, and does not guess for products missing a value", () => {
    expect(matchProducts(laptops, fields, {}).inStock.map((m) => m.product.id)).toEqual(["mac"])
    const missing: FinderProduct = { ...laptops[0], id: "x", specValues: {} }
    expect(matchProducts([missing], fields, { chip: "Apple M1" }).outcome).toBe("NOT_IN_CATALOGUE")
  })
  it("prefers in stock when some versions are out and others in", () => {
    expect(matchProducts([laptops[0]], fields, {}).outcome).toBe("IN_STOCK")
  })
})

describe("describeWant", () => {
  it("writes the request in one line", () => {
    expect(describeWant("Laptop", fields, { ram: "16 GB", chip: "Apple M1" })).toBe("Laptop: Chip Apple M1, RAM 16 GB")
    expect(describeWant("Laptop", fields, {})).toBe("Laptop: no preference")
    expect(describeWant(null, fields, { ram: "32 GB" }, "needs a backlit keyboard")).toBe("Any product: RAM 32 GB (needs a backlit keyboard)")
  })
})

describe("finderSubmissionSchema", () => {
  const base = { typeId: "laptop", email: " Asha@Example.com ", consent: true as const }
  it("needs a valid email and the consent tick", () => {
    expect(finderSubmissionSchema.safeParse({ ...base, email: "nope" }).success).toBe(false)
    expect(finderSubmissionSchema.safeParse({ ...base, consent: false }).success).toBe(false)
    const ok = finderSubmissionSchema.safeParse(base)
    expect(ok.success && ok.data.email).toBe("asha@example.com")
  })
})
