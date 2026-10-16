import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft, PackageCheck } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { interestCounts } from "@/lib/queries/interests"
import { listLowStock } from "@/lib/queries/products"
import { EmptyState } from "@/components/empty-state"
import { LowStockEmailToggle } from "@/components/products/low-stock-email-toggle"

export const metadata: Metadata = { title: "Low stock" }

export default async function LowStockPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const [rows, interested] = await Promise.all([listLowStock(organization.id), interestCounts(organization.id)])
  const out = rows.filter((row) => row.stock === 0)
  const low = rows.filter((row) => row.stock > 0)

  const table = (items: typeof rows, tone: "out" | "low") => (
    <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-2.5">Product</th><th className="px-4 py-2.5">Version</th><th className="px-4 py-2.5">In stock</th><th className="px-4 py-2.5">Warning level</th><th className="px-4 py-2.5">People asked</th></tr></thead>
        <tbody className="divide-y divide-[#EEF2FB]">
          {items.map((row) => (
            <tr key={row.variantId} className="hover:bg-[#F8FAFF]">
              <td className="px-4 py-3"><Link href={`/dashboard/products/${row.productId}`} className="font-semibold text-foreground hover:underline">{row.productName}</Link></td>
              <td className="px-4 py-3 text-neutral-600">{row.versionLabel || "Standard"}</td>
              <td className="px-4 py-3"><span className={`font-bold tabular-nums ${tone === "out" ? "text-red-700" : "text-amber-700"}`}>{row.stock}</span></td>
              <td className="px-4 py-3 tabular-nums text-neutral-500">{row.lowAt}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{interested.get(row.productId) ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/products" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to {organization.productLabelPlural.toLowerCase()}</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Low stock</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">What is sold out or running low, so you know what to order. Paused products are not listed. Each product has its own warning level on its page.</p>
      </div>
      <LowStockEmailToggle initial={organization.lowStockEmail} />
      {rows.length === 0 ? (
        <EmptyState icon={PackageCheck} title="Nothing is running low" description="Everything active is above its warning level." />
      ) : (
        <>
          {out.length > 0 && <section className="space-y-3"><h2 className="text-sm font-bold text-red-700">Sold out ({out.length})</h2>{table(out, "out")}</section>}
          {low.length > 0 && <section className="space-y-3"><h2 className="text-sm font-bold text-amber-700">Running low ({low.length})</h2>{table(low, "low")}</section>}
        </>
      )}
    </div>
  )
}
