import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ExternalLink, Package, Plus, SearchX } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { formatINR } from "@/lib/currency"
import { priceSummary } from "@/lib/product"
import { STOCK_STATUS_LABEL, summarizeStock, type StockStatus } from "@/lib/stock"
import { prisma } from "@/lib/db"
import { listLowStock, listProducts, listProductTypes } from "@/lib/queries/products"
import { interestCounts } from "@/lib/queries/interests"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { ProductsFilter } from "@/components/products/products-filter"
import { ProductRowActions } from "@/components/products/product-row-actions"
import { RenameProductsDialog } from "@/components/products/rename-products-dialog"

const STOCK_STYLE: Record<StockStatus, string> = {
  IN_STOCK: "border-emerald-200 bg-emerald-50 text-emerald-700",
  LOW: "border-amber-200 bg-amber-50 text-amber-800",
  OUT: "border-red-200 bg-red-50 text-red-700",
}

export const metadata: Metadata = { title: "Products" }

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const params = await searchParams
  const q = typeof params.q === "string" ? params.q.trim() : undefined
  const typeId = typeof params.type === "string" ? params.type : undefined
  const status = params.status === "ACTIVE" || params.status === "PAUSED" ? params.status : undefined
  const filtered = !!(q || typeId || status)
  const plural = organization.productLabelPlural

  const [products, types, interested, openAlerts, lowStock] = await Promise.all([listProducts(organization.id, { q, typeId, status }), listProductTypes(organization.id), interestCounts(organization.id), prisma.stockAlert.count({ where: { organizationId: organization.id, status: "OPEN" } }), listLowStock(organization.id)])

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-baseline gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{plural}</h1>
            <RenameProductsDialog singular={organization.productLabelSingular} plural={plural} />
          </div>
          <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Everything you sell, with its options, prices, photos and stock.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold shadow-2xs hover:bg-[#E9EFFF]">
            <Link href="/dashboard/products/low-stock">Low stock{lowStock.length > 0 ? <span className="ml-2 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">{lowStock.length}</span> : null}</Link>
          </Button>
          <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold shadow-2xs hover:bg-[#E9EFFF]">
            <Link href="/dashboard/products/alerts">Stock alerts{openAlerts > 0 ? <span className="ml-2 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">{openAlerts}</span> : null}</Link>
          </Button>
          <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold shadow-2xs hover:bg-[#E9EFFF]">
            <Link href="/dashboard/products/import">Import</Link>
          </Button>
          <Button asChild className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-2xs hover:bg-brand-700">
            <Link href="/dashboard/products/new"><Plus className="mr-1.5 size-4" /> Add {organization.productLabelSingular.toLowerCase()}</Link>
          </Button>
        </div>
      </div>

      {(products.length > 0 || filtered) && <ProductsFilter types={types} />}

      {products.length === 0 ? (
        filtered ? (
          <EmptyState icon={SearchX} title={`No ${plural.toLowerCase()} match`} description="Try a different search or clear the filters." action={<Button asChild variant="outline" className="rounded-xl border-[#C7D1EE]"><Link href="/dashboard/products">Reset filters</Link></Button>} />
        ) : (
          <EmptyState icon={Package} title={`No ${plural.toLowerCase()} yet`} description="Add the things you sell, such as laptops or sofas, with their options, prices and stock." action={<Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700"><Link href="/dashboard/products/new">Add your first {organization.productLabelSingular.toLowerCase()}</Link></Button>} />
        )
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
          <table className="w-full min-w-[840px] text-left text-xs">
            <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500">
              <tr><th className="px-4 py-2.5">Product</th><th className="px-4 py-2.5">Type</th><th className="px-4 py-2.5">Versions</th><th className="px-4 py-2.5">Price</th><th className="px-4 py-2.5">Stock</th><th className="px-4 py-2.5">Interested</th><th className="px-4 py-2.5">Status</th><th className="w-10 px-4 py-2.5" /></tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2FB]">
              {products.map((product) => {
                const price = priceSummary(product.variants.map((variant) => (variant.price === null ? null : Number(variant.price))), (amount) => formatINR(amount, { maximumFractionDigits: 0 }))
                const stock = summarizeStock(product.variants.map((variant) => variant.stockOnHand), product.lowStockAt)
                return (
                  <tr key={product.id} className="hover:bg-[#F8FAFF]">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/products/${product.id}`} className="flex items-center gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E5EBFA] bg-[#F8FAFF]">
                          {product.images[0] ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={`/api/product-images/${product.images[0].fileId}?size=thumb`} alt="" className="size-full object-cover" />
                          ) : (
                            <Package className="size-5 text-neutral-300" />
                          )}
                        </span>
                        <span className="font-semibold text-foreground hover:underline">{product.name}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-neutral-600">{product.type?.name ?? <span className="text-neutral-400">None</span>}</td>
                    <td className="px-4 py-3 tabular-nums text-neutral-600">{product.variants.length}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-700">{price ?? <span className="text-neutral-400">Not set</span>}</td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className="font-bold tabular-nums text-foreground">{stock.total}</span>
                        <span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${STOCK_STYLE[stock.status]}`}>{STOCK_STATUS_LABEL[stock.status]}</span>
                      </span>
                      {stock.outVersions > 0 && <span className="mt-0.5 block text-[11px] text-amber-700">{stock.outVersions} version{stock.outVersions === 1 ? "" : "s"} out</span>}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-neutral-700">{interested.get(product.id) ?? 0}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${product.status === "ACTIVE" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-neutral-200 bg-neutral-50 text-neutral-500"}`}>{product.status === "ACTIVE" ? "Active" : "Paused"}</span>
                      {product.productUrl && <a href={product.productUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${product.name} on your website`} className="ml-2 inline-flex align-middle text-neutral-400 hover:text-brand"><ExternalLink className="size-3.5" /></a>}
                    </td>
                    <td className="px-4 py-3"><ProductRowActions id={product.id} name={product.name} status={product.status} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
