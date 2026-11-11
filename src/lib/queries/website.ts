import "server-only"
import { prisma } from "@/lib/db"

const DAY = 86_400_000

/** How the website is doing over the last `days` days, and which known customers have been browsing it. */
export async function getWebsiteStats(organizationId: string, days = 30) {
  const since = new Date(Date.now() - days * DAY)
  const [views, visitorsSeen, knownSeen, topPages, topProducts, newVisitors, lastView, browsing] = await Promise.all([
    prisma.sitePageView.count({ where: { organizationId, viewedAt: { gte: since } } }),
    prisma.siteVisitor.count({ where: { organizationId, lastSeenAt: { gte: since } } }),
    prisma.siteVisitor.count({ where: { organizationId, lastSeenAt: { gte: since }, leadId: { not: null } } }),
    prisma.sitePageView.groupBy({ by: ["host", "path"], where: { organizationId, viewedAt: { gte: since } }, _count: { _all: true }, orderBy: { _count: { path: "desc" } }, take: 8 }),
    prisma.sitePageView.groupBy({ by: ["productId"], where: { organizationId, viewedAt: { gte: since }, productId: { not: null } }, _count: { _all: true }, orderBy: { _count: { productId: "desc" } }, take: 8 }),
    prisma.siteVisitor.groupBy({ by: ["firstSource"], where: { organizationId, firstSeenAt: { gte: since } }, _count: { _all: true }, orderBy: { _count: { firstSource: "desc" } }, take: 8 }),
    prisma.sitePageView.findFirst({ where: { organizationId }, orderBy: { viewedAt: "desc" }, select: { viewedAt: true } }),
    prisma.siteVisitor.findMany({
      where: { organizationId, leadId: { not: null }, lastSeenAt: { gte: new Date(Date.now() - 7 * DAY) } },
      orderBy: { lastSeenAt: "desc" },
      take: 15,
      select: { id: true, lastSeenAt: true, lead: { select: { id: true, name: true, assignedTo: { select: { name: true } } } }, pageViews: { orderBy: { viewedAt: "desc" }, take: 3, select: { path: true, title: true, product: { select: { name: true } } } }, _count: { select: { pageViews: true } } },
    }),
  ])
  const products = topProducts.length ? await prisma.product.findMany({ where: { id: { in: topProducts.map((row) => row.productId!) } }, select: { id: true, name: true } }) : []
  const productName = new Map(products.map((product) => [product.id, product.name]))
  return {
    days,
    views,
    visitors: visitorsSeen,
    known: knownSeen,
    lastViewAt: lastView?.viewedAt ?? null,
    pages: topPages.map((row) => ({ host: row.host, path: row.path, count: row._count._all })),
    products: topProducts.map((row) => ({ name: productName.get(row.productId!) ?? "A product", count: row._count._all })),
    sources: newVisitors.map((row) => ({ source: row.firstSource ?? "direct", count: row._count._all })),
    browsing: browsing.filter((row) => row.lead).map((row) => ({ leadId: row.lead!.id, name: row.lead!.name ?? "Unnamed lead", owner: row.lead!.assignedTo?.name ?? null, lastSeenAt: row.lastSeenAt, views: row._count.pageViews, recent: row.pageViews.map((view) => view.product?.name ?? view.title ?? view.path) })),
  }
}
