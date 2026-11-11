import "server-only"
import { prisma } from "@/lib/db"
import { dailyIncome, demandRows, incomeBySource, averageDaysToBuy, stockTotals, topProducts, type SaleInput } from "@/lib/insights"
import { summarizeSales } from "@/lib/sales"
import { formatDateInZone, resolveDateRange } from "@/lib/timezone"
import { SOURCE_TYPE_META } from "@/components/sources/source-types"

const LIMIT = 20_000
const num = (value: { toString(): string } | null) => (value === null ? null : Number(value))

/**
 * Everything the Sales and stock page shows. The money and activity figures cover the chosen dates; demand and stock are how things stand
 * right now. Each query is limited to one company and to a sensible size, and `truncated` says so if a limit was hit.
 */
export async function getInsights(organization: { id: string; timezone: string }, from: string, to: string) {
  const range = resolveDateRange(from, to, organization.timezone)
  const dateFilter = { ...(range.gte ? { gte: range.gte } : {}), ...(range.lt ? { lt: range.lt } : {}) }
  const orgId = organization.id

  const [salesRows, leadGroups, linkedInterests, qrWaiting, products, variants, alertCount, recipients, offerCodesGiven, offerCodesUsed, redemptions, offers] = await Promise.all([
    prisma.productSale.findMany({
      where: { organizationId: orgId, createdAt: dateFilter },
      take: LIMIT,
      select: { createdAt: true, productId: true, productName: true, quantity: true, unitPrice: true, unitCost: true, leadId: true, lead: { select: { sourceName: true, sourceType: true, receivedAt: true } } },
    }),
    prisma.lead.groupBy({ by: ["sourceType", "sourceName"], where: { organizationId: orgId, receivedAt: dateFilter }, _count: { _all: true } }),
    prisma.leadInterest.findMany({ where: { organizationId: orgId, product: { deletedAt: null } }, take: LIMIT, select: { productId: true, variantIds: true } }),
    prisma.productEnquiry.findMany({ where: { organizationId: orgId, status: "OPEN", outcome: "OUT_OF_STOCK", productId: { not: null } }, take: LIMIT, select: { productId: true, variantIds: true } }),
    prisma.product.findMany({ where: { organizationId: orgId, deletedAt: null }, select: { id: true, name: true, variants: { where: { archivedAt: null }, select: { id: true, stockOnHand: true } } } }),
    prisma.productVariant.findMany({ where: { archivedAt: null, product: { organizationId: orgId, deletedAt: null, status: "ACTIVE" } }, take: LIMIT, select: { stockOnHand: true, price: true, costPrice: true, product: { select: { lowStockAt: true } } } }),
    prisma.stockAlert.count({ where: { organizationId: orgId, createdAt: dateFilter } }),
    prisma.stockAlertRecipient.findMany({ where: { organizationId: orgId, status: "SENT", sentAt: dateFilter }, take: LIMIT, select: { leadId: true, productId: true, sentAt: true, clickedAt: true } }),
    prisma.offerCode.count({ where: { organizationId: orgId, createdAt: dateFilter } }),
    prisma.offerCode.groupBy({ by: ["offerId"], where: { organizationId: orgId, status: "REDEEMED", redeemedAt: dateFilter }, _count: { _all: true } }),
    prisma.offerRedemption.groupBy({ by: ["offerId"], where: { organizationId: orgId, createdAt: dateFilter }, _count: { _all: true } }),
    prisma.offer.findMany({ where: { organizationId: orgId, status: { not: "ARCHIVED" } }, select: { id: true, name: true, codeType: true, codes: { where: { createdAt: dateFilter }, select: { id: true } } } }),
  ])

  const sales: SaleInput[] = salesRows.map((row) => ({
    createdAt: row.createdAt,
    productId: row.productId,
    productName: row.productName,
    quantity: row.quantity,
    unitPrice: num(row.unitPrice),
    unitCost: num(row.unitCost),
    leadId: row.leadId,
    leadSource: row.lead ? (row.lead.sourceType === "MANUAL" || row.lead.sourceType === "IMPORT" ? SOURCE_TYPE_META[row.lead.sourceType].label : row.lead.sourceName) : null,
    leadReceivedAt: row.lead?.receivedAt ?? null,
  }))
  const summary = summarizeSales(sales.map((sale) => ({ quantity: sale.quantity, unitPrice: sale.unitPrice, unitCost: sale.unitCost, fromCrm: sale.leadId !== null })))

  const productMap = new Map(products.map((product) => [product.id, { name: product.name, variants: product.variants.map((variant) => ({ id: variant.id, stock: variant.stockOnHand })) }]))
  // People who asked through a QR code or import count as demand too, even though they are not leads.
  const interests = [...linkedInterests, ...qrWaiting.flatMap((row) => (row.productId ? [{ productId: row.productId, variantIds: row.variantIds }] : []))]
  const demand = demandRows(interests, productMap)

  // Of the people we told, how many opened the link, and how many went on to buy that product afterwards.
  const toldLeads = [...new Set(recipients.flatMap((row) => (row.leadId ? [row.leadId] : [])))]
  const boughtAfter = toldLeads.length
    ? await prisma.productSale.findMany({ where: { organizationId: orgId, leadId: { in: toldLeads.slice(0, 5000) } }, select: { leadId: true, productId: true, createdAt: true } })
    : []
  const bought = new Set(recipients.filter((row) => row.leadId && boughtAfter.some((sale) => sale.leadId === row.leadId && sale.productId === row.productId && row.sentAt && sale.createdAt >= row.sentAt)).map((row) => `${row.leadId}:${row.productId}`))

  const usedByOffer = new Map<string, number>()
  for (const row of [...offerCodesUsed, ...redemptions]) usedByOffer.set(row.offerId, (usedByOffer.get(row.offerId) ?? 0) + row._count._all)
  const offerRows = offers
    .map((offer) => ({ id: offer.id, name: offer.name, shared: offer.codeType === "SHARED", given: offer.codes.length, used: usedByOffer.get(offer.id) ?? 0 }))
    .filter((offer) => offer.given > 0 || offer.used > 0)
    .sort((a, b) => b.used - a.used || b.given - a.given)

  return {
    summary,
    crmShare: summary.revenue > 0 ? summary.crmRevenue / summary.revenue : 0,
    averageDaysToBuy: averageDaysToBuy(sales),
    daily: dailyIncome(sales, from, to, (date) => formatDateInZone(date, organization.timezone)),
    topProducts: topProducts(sales).slice(0, 10),
    bySource: incomeBySource(sales),
    demand: demand.slice(0, 15),
    stock: stockTotals(variants.map((variant) => ({ stock: variant.stockOnHand, price: num(variant.price), cost: num(variant.costPrice), lowAt: variant.product.lowStockAt }))),
    alerts: { created: alertCount, told: recipients.length, opened: recipients.filter((row) => row.clickedAt).length, bought: bought.size },
    offers: { given: offerCodesGiven, used: [...usedByOffer.values()].reduce((sum, count) => sum + count, 0), rows: offerRows },
    leadsBySource: leadGroups
      .map((group) => ({ source: group.sourceType === "MANUAL" || group.sourceType === "IMPORT" ? SOURCE_TYPE_META[group.sourceType].label : group.sourceName, count: group._count._all }))
      .reduce((rows, group) => {
        const existing = rows.find((row) => row.source === group.source)
        if (existing) existing.count += group.count
        else rows.push({ ...group })
        return rows
      }, [] as { source: string; count: number }[])
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    truncated: salesRows.length >= LIMIT || interests.length >= LIMIT,
  }
}

/** A light summary for the Overview page: this month's income and units, and how many products there are. One query, no row lists. */
export async function getOverviewSales(organization: { id: string; timezone: string }) {
  const monthStart = resolveDateRange(`${formatDateInZone(new Date(), organization.timezone).slice(0, 8)}01`, null, organization.timezone).gte
  const [[row], products] = await Promise.all([
    prisma.$queryRaw<{ income: number | null; units: bigint | null; sales: bigint }[]>`
      SELECT SUM("quantity" * "unitPrice")::float8 AS income, SUM("quantity") AS units, COUNT(*) AS sales
      FROM "ProductSale" WHERE "organizationId" = ${organization.id} AND "createdAt" >= ${monthStart}`,
    prisma.product.count({ where: { organizationId: organization.id, deletedAt: null } }),
  ])
  return { income: row?.income ?? 0, units: Number(row?.units ?? 0), sales: Number(row?.sales ?? 0), products }
}
