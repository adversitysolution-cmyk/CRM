import "server-only"
import { prisma } from "@/lib/db"

export type PickerProduct = { id: string; name: string; versions: { id: string; label: string }[] }

/** Products a customer can be linked to, with their versions, for the pickers. */
export async function listProductsForPicker(organizationId: string, { alsoInclude = [] }: { alsoInclude?: string[] } = {}): Promise<PickerProduct[]> {
  // Paused products are hidden so nobody new is linked to them, but ones already chosen stay visible so editing does not drop them.
  const products = await prisma.product.findMany({
    where: { organizationId, deletedAt: null, OR: [{ status: "ACTIVE" }, ...(alsoInclude.length ? [{ id: { in: alsoInclude } }] : [])] },
    orderBy: { name: "asc" },
    take: 1000,
    select: { id: true, name: true, variants: { where: { archivedAt: null }, orderBy: { position: "asc" }, select: { id: true, label: true } } },
  })
  return products.map((product) => ({ id: product.id, name: product.name, versions: product.variants.map((variant) => ({ id: variant.id, label: variant.label })) }))
}

export async function getLeadInterests(organizationId: string, leadId: string) {
  return prisma.leadInterest.findMany({
    where: { organizationId, leadId, product: { deletedAt: null } },
    orderBy: { createdAt: "asc" },
    include: { product: { select: { id: true, name: true, variants: { where: { archivedAt: null }, orderBy: { position: "asc" }, select: { id: true, label: true, stockOnHand: true, price: true, costPrice: true } } } } },
  })
}

/** The people interested in a product, in the order they asked: first in line first. */
export async function listProductInterests(organizationId: string, productId: string, take = 200) {
  return prisma.leadInterest.findMany({
    where: { organizationId, productId },
    orderBy: { createdAt: "asc" },
    take,
    include: { lead: { select: { id: true, name: true, email: true, phone: true } } },
  })
}

export async function interestCounts(organizationId: string) {
  const rows = await prisma.leadInterest.groupBy({ by: ["productId"], where: { organizationId, product: { deletedAt: null } }, _count: { _all: true } })
  return new Map(rows.map((row) => [row.productId, row._count._all]))
}

export async function listProductSales(organizationId: string, productId: string, take = 30) {
  return prisma.productSale.findMany({
    where: { organizationId, productId },
    orderBy: { createdAt: "desc" },
    take,
    include: { lead: { select: { id: true, name: true, email: true, phone: true } } },
  })
}

/** Totals over every sale of a product, not just the page shown. */
export async function productSaleTotals(organizationId: string, productId: string) {
  return prisma.productSale.findMany({ where: { organizationId, productId }, select: { quantity: true, unitPrice: true, unitCost: true, leadId: true } })
}

export async function listLeadSales(organizationId: string, leadId: string) {
  return prisma.productSale.findMany({ where: { organizationId, leadId }, orderBy: { createdAt: "desc" }, take: 50 })
}
