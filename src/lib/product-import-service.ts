import "server-only"
import type { Prisma, ProductType } from "@prisma/client"
import { prisma } from "@/lib/db"
import { parseCustomValues, parseOptions } from "@/lib/custom-fields"
import { addProductField } from "@/lib/product-fields"
import { variantLabel, type ProductFieldDef } from "@/lib/product"
import { adjustStock } from "@/lib/stock-service"
import { DEFAULT_LOW_STOCK } from "@/lib/stock"
import { productRowKey, type CheckedProductRecord, type ProductImportSettings } from "@/lib/product-import"

type Row = Extract<CheckedProductRecord, { ok: true }>
export type Ctx = { organizationId: string; userId: string; fileName: string; settings: ProductImportSettings; typeCache: Map<string, ProductType | null> }

export function newContext(base: Omit<Ctx, "typeCache">): Ctx {
  return { ...base, typeCache: new Map() }
}

type VariantRow = { id: string; sku: string | null; stockOnHand: number; optionValues: Prisma.JsonValue; price: Prisma.Decimal | null; label: string }
type ProductRow = { id: string; typeId: string | null; lowStockAt: number; variants: VariantRow[] }

export type Plan =
  | { kind: "invalid"; reason: string }
  | { kind: "skip"; reason: string; key: string | null }
  | { kind: "apply"; mode: "create" | "update"; newProduct: boolean; key: string | null; type: ProductType | null; product: ProductRow | null; variant: VariantRow | null }

const insensitive = (value: string) => ({ equals: value, mode: "insensitive" as const })

async function findType(ctx: Ctx, name: string) {
  const cacheKey = name.toLowerCase()
  if (!ctx.typeCache.has(cacheKey)) {
    ctx.typeCache.set(cacheKey, await prisma.productType.findFirst({ where: { organizationId: ctx.organizationId, name: insensitive(name) } }))
  }
  return ctx.typeCache.get(cacheKey) ?? null
}

async function typeFields(organizationId: string, typeId: string): Promise<ProductFieldDef[]> {
  const rows = await prisma.customField.findMany({ where: { organizationId, entity: "PRODUCT", productTypeId: typeId, archivedAt: null }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] })
  return rows.map((row) => ({ id: row.id, key: row.key, label: row.label, type: row.type, options: parseOptions(row.options), variantOption: row.variantOption, productTypeId: row.productTypeId }))
}

const productSelect = { id: true, typeId: true, lowStockAt: true, variants: { where: { archivedAt: null }, orderBy: { position: "asc" as const }, select: { id: true, sku: true, stockOnHand: true, optionValues: true, price: true, label: true } } }

/**
 * Works out what a row would do, without changing anything: add a new product, add a version to a product that exists,
 * update a version that exists, or skip. The preview shows this; importing carries it out.
 */
export async function planRow(ctx: Ctx, row: Row): Promise<Plan> {
  const { settings } = ctx
  const key = productRowKey(row, settings.matchBy)
  if (settings.matchBy === "sku" && !row.sku) return { kind: "invalid", reason: "No SKU in this row (you chose to find products by SKU)" }
  const typeName = row.type ?? settings.fixedType
  if ((row.options.length || row.details.length) && !typeName) return { kind: "invalid", reason: "Options and details need a product type. Add a Type column or choose one" }
  const type = typeName ? await findType(ctx, typeName) : null

  let product: ProductRow | null = null
  let variant: VariantRow | null = null
  if (settings.matchBy === "sku" && row.sku) {
    const found = await prisma.productVariant.findFirst({
      where: { sku: insensitive(row.sku), archivedAt: null, product: { organizationId: ctx.organizationId, deletedAt: null } },
      select: { id: true, product: { select: productSelect } },
    })
    if (found) {
      product = found.product
      variant = found.product.variants.find((item) => item.id === found.id) ?? null
    }
  }
  if (!product) product = await prisma.product.findFirst({ where: { organizationId: ctx.organizationId, deletedAt: null, name: insensitive(row.name) }, select: productSelect })

  if (product && !variant && settings.matchBy === "name") {
    // Same options means the same version. A product with no options has just one.
    const fields = product.typeId ? await typeFields(ctx.organizationId, product.typeId) : []
    const optionFields = fields.filter((field) => field.variantOption)
    const wanted = new Map(row.options.map((item) => [item.label.toLowerCase(), item.value.toLowerCase()]))
    variant =
      product.variants.find((candidate) => {
        const values = candidate.optionValues as Record<string, string>
        if (optionFields.length === 0) return wanted.size === 0
        return optionFields.every((field) => (wanted.get(field.label.toLowerCase()) ?? "") === (values[field.key] ?? "").toLowerCase()) && [...wanted.keys()].every((label) => optionFields.some((field) => field.label.toLowerCase() === label))
      }) ?? null
  }

  const mode = variant ? "update" : "create"
  if (settings.action === "add" && mode === "update") return { kind: "skip", reason: "Already exists", key }
  if (settings.action === "update" && mode === "create") return { kind: "skip", reason: "Not found, so nothing to update", key }
  if (product && !variant && settings.matchBy === "name" && product.typeId) {
    const fields = await typeFields(ctx.organizationId, product.typeId)
    const optionFields = fields.filter((field) => field.variantOption)
    if (optionFields.length > 0 && row.options.length === 0) return { kind: "invalid", reason: `This product has options (${optionFields.map((field) => field.label).join(", ")}). Add them to the row` }
  }
  return { kind: "apply", mode, newProduct: !product, key, type, product, variant }
}

export type Outcome = { productCreated: boolean; versionCreated: boolean; versionUpdated: boolean; stockChanged: boolean; warnings: string[] }

/** Carries out a plan: creates what is missing, updates what exists, and puts every stock change through the stock log. */
export async function applyPlan(ctx: Ctx, row: Row, plan: Extract<Plan, { kind: "apply" }>): Promise<Outcome | { error: string }> {
  const { organizationId, settings } = ctx
  const warnings: string[] = []
  const typeName = row.type ?? settings.fixedType

  let type = plan.type
  if (typeName && !type) {
    type = await prisma.productType.create({ data: { organizationId, name: typeName } }).catch(async () => findType(ctx, typeName))
    ctx.typeCache.set(typeName.toLowerCase(), type)
  }
  const typeId = plan.product?.typeId ?? type?.id ?? null
  let fields = typeId ? await typeFields(organizationId, typeId) : []

  // Options and details that do not exist yet are created from the column headings.
  const optionKeys: { label: string; key: string; value: string }[] = []
  for (const item of row.options) {
    let field = fields.find((candidate) => candidate.label.toLowerCase() === item.label.toLowerCase() && candidate.variantOption)
    if (!field && typeId) {
      const added = await addProductField(organizationId, { typeId, label: item.label, type: "TEXT", options: [], variantOption: true })
      if (!added.ok) return { error: `Could not add the option "${item.label}": ${added.message}` }
      field = added.field
      fields = [...fields, field]
    }
    if (field) optionKeys.push({ label: item.label, key: field.key, value: item.value })
  }
  const rawSpecs: Record<string, unknown> = {}
  for (const item of row.details) {
    let field = fields.find((candidate) => candidate.label.toLowerCase() === item.label.toLowerCase() && !candidate.variantOption)
    if (!field && typeId) {
      if (fields.some((candidate) => candidate.label.toLowerCase() === item.label.toLowerCase())) {
        warnings.push(`"${item.label}" is an option on this type, not a detail, so it was ignored`)
        continue
      }
      const added = await addProductField(organizationId, { typeId, label: item.label, type: settings.detailKinds[item.label] ?? "TEXT", options: [], variantOption: false })
      if (!added.ok) return { error: `Could not add the detail "${item.label}": ${added.message}` }
      field = added.field
      fields = [...fields, field]
    }
    if (field) rawSpecs[field.key] = item.value
  }
  const specFields = fields.filter((field) => !field.variantOption)
  const specs = parseCustomValues(specFields, rawSpecs)
  for (const message of Object.values(specs.errors)) warnings.push(`${message}; left blank`)

  const optionFields = fields.filter((field) => field.variantOption)
  const optionValues: Record<string, string> = {}
  for (const field of optionFields) {
    const found = optionKeys.find((item) => item.key === field.key)
    if (found) optionValues[field.key] = found.value
  }
  if (optionFields.length > 0 && optionFields.some((field) => !optionValues[field.key]) && !plan.variant) return { error: `Fill in every option (${optionFields.map((field) => field.label).join(", ")}) for this version` }
  const label = variantLabel(optionFields, optionValues)

  const keepBlanks = settings.keepBlanks
  const outcome: Outcome = { productCreated: false, versionCreated: false, versionUpdated: false, stockChanged: false, warnings }

  const variantId = await prisma.$transaction(async (tx) => {
    let productId = plan.product?.id
    if (!productId) {
      const created = await tx.product.create({
        data: { organizationId, typeId, name: row.name, description: row.description, productUrl: row.url, lowStockAt: row.lowStock ?? DEFAULT_LOW_STOCK, specValues: specs.values as Prisma.InputJsonObject },
        select: { id: true },
      })
      productId = created.id
      outcome.productCreated = true
    } else {
      const patch: Prisma.ProductUpdateInput = {}
      if (row.description !== null || !keepBlanks) patch.description = row.description
      if (row.url !== null || !keepBlanks) patch.productUrl = row.url
      if (row.lowStock !== null) patch.lowStockAt = row.lowStock
      if (Object.keys(specs.values).length) {
        const current = await tx.product.findUnique({ where: { id: productId }, select: { specValues: true } })
        patch.specValues = { ...(current?.specValues as Record<string, unknown>), ...specs.values } as Prisma.InputJsonObject
      }
      if (Object.keys(patch).length) await tx.product.update({ where: { id: productId }, data: patch })
    }

    if (plan.variant) {
      const patch: Prisma.ProductVariantUpdateInput = {}
      if (row.price !== null || !keepBlanks) patch.price = row.price
      if (row.sku !== null || !keepBlanks) patch.sku = row.sku
      if (Object.keys(patch).length) await tx.productVariant.update({ where: { id: plan.variant.id }, data: patch })
      outcome.versionUpdated = true
      return plan.variant.id
    }
    const position = await tx.productVariant.count({ where: { productId } })
    const created = await tx.productVariant.create({ data: { productId, label, optionValues, sku: row.sku, price: row.price, position }, select: { id: true } })
    outcome.versionCreated = true
    return created.id
  })

  if (row.stock !== null) {
    const note = `Import: ${ctx.fileName}`.slice(0, 200)
    const current = plan.variant?.stockOnHand ?? 0
    const request = !plan.variant
      ? row.stock > 0 ? { reason: "OPENING" as const, quantity: row.stock } : null
      : settings.stockMode === "set"
        ? row.stock !== current ? { reason: "CORRECTION" as const, quantity: row.stock } : null
        : row.stock > 0 ? { reason: "RECEIVED" as const, quantity: row.stock } : null
    if (request) {
      const result = await adjustStock({ organizationId, variantId, userId: ctx.userId, note, ...request })
      if (result.ok) outcome.stockChanged = true
      else warnings.push(`Stock not changed: ${result.message}`)
    }
  }
  return outcome
}
