import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { parseOptions } from "@/lib/custom-fields"
import type { ProductFieldDef } from "@/lib/product"

export async function listProductTypes(organizationId: string) {
  return prisma.productType.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } })
}

export async function listProductFields(organizationId: string): Promise<ProductFieldDef[]> {
  const rows = await prisma.customField.findMany({
    where: { organizationId, entity: "PRODUCT", archivedAt: null },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  })
  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    label: row.label,
    type: row.type,
    options: parseOptions(row.options),
    variantOption: row.variantOption,
    productTypeId: row.productTypeId,
  }))
}

/** Values people have already typed for each option (RAM, colour…), offered as suggestions so spelling stays consistent. */
export async function variantOptionSuggestions(organizationId: string) {
  const variants = await prisma.productVariant.findMany({
    where: { archivedAt: null, product: { organizationId, deletedAt: null } },
    select: { optionValues: true },
    take: 5000,
  })
  const found: Record<string, Set<string>> = {}
  for (const variant of variants) {
    for (const [key, value] of Object.entries(variant.optionValues as Record<string, unknown>))
      if (typeof value === "string" && value) (found[key] ??= new Set()).add(value)
  }
  return Object.fromEntries(Object.entries(found).map(([key, values]) => [key, [...values].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))]))
}

export type ProductListFilters = { q?: string; typeId?: string; status?: "ACTIVE" | "PAUSED" }

export async function listProducts(organizationId: string, filters: ProductListFilters = {}) {
  const where: Prisma.ProductWhereInput = {
    organizationId,
    deletedAt: null,
    ...(filters.typeId === "none" ? { typeId: null } : filters.typeId ? { typeId: filters.typeId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.q ? { name: { contains: filters.q, mode: "insensitive" } } : {}),
  }
  return prisma.product.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 500,
    include: {
      type: { select: { id: true, name: true } },
      variants: { where: { archivedAt: null }, orderBy: { position: "asc" }, select: { id: true, price: true, stockOnHand: true } },
      images: { orderBy: { position: "asc" }, take: 1, select: { fileId: true } },
    },
  })
}

export async function getProduct(organizationId: string, id: string) {
  return prisma.product.findFirst({
    where: { id, organizationId, deletedAt: null },
    include: {
      type: { select: { id: true, name: true } },
      variants: { where: { archivedAt: null }, orderBy: { position: "asc" } },
      images: { orderBy: { position: "asc" } },
    },
  })
}

export async function listStockMovements(organizationId: string, productId: string, take = 50) {
  return prisma.stockMovement.findMany({
    where: { organizationId, productId },
    orderBy: { createdAt: "desc" },
    take,
    include: { variant: { select: { label: true } }, createdBy: { select: { name: true } } },
  })
}

export type LowStockRow = { variantId: string; productId: string; productName: string; versionLabel: string; stock: number; lowAt: number }

/** Every active version that is out or at its warning level, emptiest first. Paused products are left out. */
export async function listLowStock(organizationId: string): Promise<LowStockRow[]> {
  const rows = await prisma.$queryRaw<{ variantId: string; productId: string; productName: string; versionLabel: string; stock: number; lowAt: number }[]>`
    SELECT v."id" AS "variantId", p."id" AS "productId", p."name" AS "productName", v."label" AS "versionLabel", v."stockOnHand" AS "stock", p."lowStockAt" AS "lowAt"
    FROM "ProductVariant" v
    JOIN "Product" p ON p."id" = v."productId"
    WHERE p."organizationId" = ${organizationId} AND p."deletedAt" IS NULL AND p."status" = 'ACTIVE' AND v."archivedAt" IS NULL AND v."stockOnHand" <= p."lowStockAt"
    ORDER BY v."stockOnHand" ASC, p."name" ASC
    LIMIT 200`
  return rows
}
