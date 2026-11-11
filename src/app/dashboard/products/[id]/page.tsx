import Link from "next/link"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { formatInZone } from "@/lib/timezone"
import { getProduct, listProductFields, listProductTypes, listStockMovements, variantOptionSuggestions } from "@/lib/queries/products"
import { ProductForm } from "@/components/products/product-form"
import { ProductPhotos } from "@/components/products/product-photos"
import { StockPanel } from "@/components/products/stock-panel"
import { InterestList } from "@/components/products/interest-list"
import { isWaiting } from "@/lib/interest"
import { listProductInterests, listProductSales, productSaleTotals } from "@/lib/queries/interests"
import { SalesPanel } from "@/components/products/sales-panel"
import { prisma } from "@/lib/db"
import { maskEmail, maskPhone } from "@/lib/mask"
import { StockHistory } from "@/components/products/stock-history"

export const metadata: Metadata = { title: "Product" }

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { id } = await params
  const product = await getProduct(organization.id, id)
  if (!product) notFound()
  const [types, fields, suggestions, movements, interested, interestTotal, sales, saleTotals] = await Promise.all([
    listProductTypes(organization.id),
    listProductFields(organization.id),
    variantOptionSuggestions(organization.id),
    listStockMovements(organization.id, product.id),
    listProductInterests(organization.id, product.id),
    prisma.leadInterest.count({ where: { organizationId: organization.id, productId: product.id } }),
    listProductSales(organization.id, product.id),
    productSaleTotals(organization.id, product.id),
  ])
  const versionStock = product.variants.map((variant) => ({ id: variant.id, stock: variant.stockOnHand }))
  const versionLabel = new Map(product.variants.map((variant) => [variant.id, variant.label || "Standard"]))
  const plural = organization.productLabelPlural.toLowerCase()

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/products" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to {plural}</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{product.name}</h1>
      </div>

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-foreground">Stock</h2>
          <p className="text-[11px] text-neutral-500">Press <strong>Received</strong> when new stock arrives and <strong>Sold</strong> when one is sold. Every change is saved in the history below.</p>
        </div>
        <StockPanel productName={product.name} rows={product.variants.map((variant) => ({ id: variant.id, label: variant.label, stock: variant.stockOnHand, price: variant.price === null ? null : Number(variant.price), cost: variant.costPrice === null ? null : Number(variant.costPrice) }))} lowStockAt={product.lowStockAt} />
      </section>

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-foreground">Interested <span className="font-medium text-neutral-400">({interestTotal})</span></h2>
          <p className="text-[11px] text-neutral-500">Customers who asked about this, in the order they asked.</p>
        </div>
        <InterestList
          total={interestTotal}
          productName={product.name}
          versions={product.variants.map((variant) => ({ id: variant.id, label: variant.label, stock: variant.stockOnHand, price: variant.price === null ? null : Number(variant.price), cost: variant.costPrice === null ? null : Number(variant.costPrice) }))}
          rows={interested.map((item) => ({
            id: item.id,
            leadId: item.lead.id,
            name: item.lead.name ?? item.lead.email ?? item.lead.phone ?? "Customer",
            contact: [item.lead.phone ? maskPhone(item.lead.phone) : "", item.lead.email ? maskEmail(item.lead.email) : ""].filter(Boolean).join("  ·  "),
            wantedVariantIds: item.variantIds,
            wants: item.variantIds.length ? item.variantIds.map((id) => versionLabel.get(id)).filter(Boolean).join(", ") || "Any version" : "Any version",
            since: formatInZone(item.createdAt, organization.timezone).split(",").slice(0, 2).join(","),
            waiting: isWaiting(item.variantIds, versionStock),
          }))}
        />
      </section>

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-foreground">Sales</h2>
          <p className="text-[11px] text-neutral-500">Every sale you record, with its money value. Income is split between customers in LeadHub and everyone else.</p>
        </div>
        <SalesPanel
          totals={saleTotals.map((sale) => ({ quantity: sale.quantity, unitPrice: sale.unitPrice === null ? null : Number(sale.unitPrice), unitCost: sale.unitCost === null ? null : Number(sale.unitCost), fromCrm: sale.leadId !== null }))}
          lines={sales.map((sale) => ({
            id: sale.id,
            whenLabel: formatInZone(sale.createdAt, organization.timezone).split(",").slice(0, 2).join(","),
            version: sale.variantLabel,
            quantity: sale.quantity,
            unitPrice: sale.unitPrice === null ? null : Number(sale.unitPrice),
            unitCost: sale.unitCost === null ? null : Number(sale.unitCost),
            leadId: sale.leadId,
            buyer: sale.lead ? (sale.lead.name ?? sale.lead.email ?? sale.lead.phone ?? "Customer") : (sale.buyerLabel ?? ""),
          }))}
        />
      </section>

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-foreground">Photos</h2>
        <ProductPhotos productId={product.id} photos={product.images.map((image) => ({ id: image.id, fileId: image.fileId }))} />
      </section>

      <ProductForm
        initial={{
          id: product.id,
          name: product.name,
          typeId: product.typeId,
          lowStockAt: String(product.lowStockAt),
          description: product.description ?? "",
          productUrl: product.productUrl ?? "",
          warrantyMonths: product.warrantyMonths ? String(product.warrantyMonths) : "",
          specValues: product.specValues as Record<string, unknown>,
          variants: product.variants.map((variant) => ({
            id: variant.id,
            optionValues: variant.optionValues as Record<string, string>,
            sku: variant.sku ?? "",
            price: variant.price === null ? "" : String(Number(variant.price)),
            cost: variant.costPrice === null ? "" : String(Number(variant.costPrice)),
            openingStock: "",
          })),
        }}
        types={types}
        fields={fields}
        suggestions={suggestions}
      />

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-foreground">Stock history</h2>
          <p className="text-[11px] text-neutral-500">The latest {movements.length === 50 ? "50 changes" : "changes"}, newest first.</p>
        </div>
        <StockHistory
          showVersion={product.variants.length > 1}
          rows={movements.map((movement) => ({
            id: movement.id,
            whenLabel: formatInZone(movement.createdAt, organization.timezone),
            version: movement.variant.label,
            delta: movement.delta,
            after: movement.quantityAfter,
            reason: movement.reason,
            note: movement.note,
            who: movement.createdBy.name,
          }))}
        />
      </section>
    </div>
  )
}
