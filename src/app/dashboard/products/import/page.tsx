import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatInZone } from "@/lib/timezone"
import { listProductTypes } from "@/lib/queries/products"
import { ProductImportWizard } from "@/components/products/product-import-wizard"

export const metadata: Metadata = { title: "Import products" }

export default async function ImportProductsPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const [types, imports] = await Promise.all([
    listProductTypes(organization.id),
    prisma.productImport.findMany({ where: { organizationId: organization.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ])
  const plural = organization.productLabelPlural.toLowerCase()

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/products" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to {plural}</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Import {plural} and stock</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Bring in a list from Excel, CSV or Google Sheets. Nothing is saved until you review it.</p>
      </div>
      <ProductImportWizard types={types.map((type) => type.name)} />

      {imports.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-foreground">Recent imports</h2>
          <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500">
                <tr><th className="px-4 py-2.5">File</th><th className="px-4 py-2.5">When</th><th className="px-4 py-2.5">New</th><th className="px-4 py-2.5">Updated</th><th className="px-4 py-2.5">Stock changes</th><th className="px-4 py-2.5">Skipped</th><th className="px-4 py-2.5">Problems</th></tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2FB]">
                {imports.map((item) => (
                  <tr key={item.id}>
                    <td className="max-w-[220px] truncate px-4 py-3 font-semibold text-foreground">{item.fileName}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{formatInZone(item.createdAt, organization.timezone)}</td>
                    <td className="px-4 py-3 tabular-nums">{item.productsCreated + item.versionsCreated}</td>
                    <td className="px-4 py-3 tabular-nums">{item.versionsUpdated}</td>
                    <td className="px-4 py-3 tabular-nums">{item.stockChanges}</td>
                    <td className="px-4 py-3 tabular-nums text-neutral-600">{item.skippedCount}</td>
                    <td className="px-4 py-3 tabular-nums text-neutral-600">{item.invalidCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
