import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { listProductFields, listProductTypes, variantOptionSuggestions } from "@/lib/queries/products"
import { ProductForm } from "@/components/products/product-form"

export const metadata: Metadata = { title: "Add product" }

export default async function NewProductPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const [types, fields, suggestions] = await Promise.all([listProductTypes(organization.id), listProductFields(organization.id), variantOptionSuggestions(organization.id)])
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/products" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to {organization.productLabelPlural.toLowerCase()}</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Add a {organization.productLabelSingular.toLowerCase()}</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Only the name is required.</p>
      </div>
      <ProductForm
        initial={{ name: "", typeId: null, lowStockAt: "2", description: "", productUrl: "", warrantyMonths: "", specValues: {}, variants: [{ optionValues: {}, sku: "", price: "", cost: "", openingStock: "" }] }}
        types={types}
        fields={fields}
        suggestions={suggestions}
      />
    </div>
  )
}
