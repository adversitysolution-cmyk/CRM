import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { BellRing, ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatInZone } from "@/lib/timezone"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Stock alerts" }

export default async function StockAlertsPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const alerts = await prisma.stockAlert.findMany({
    where: { organizationId: organization.id },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 50,
    include: {
      product: { select: { name: true } },
      variant: { select: { label: true, stockOnHand: true } },
      _count: { select: { recipients: { where: { status: "SENT" } } } },
    },
  })
  const open = alerts.filter((alert) => alert.status === "OPEN")
  const closed = alerts.filter((alert) => alert.status !== "OPEN")

  const row = (alert: (typeof alerts)[number]) => (
    <tr key={alert.id} className="hover:bg-[#F8FAFF]">
      <td className="px-4 py-3"><Link href={`/dashboard/products/alerts/${alert.id}`} className="font-semibold text-foreground hover:underline">{alert.kind === "PRICE_DROP" ? <span className="mr-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Price drop</span> : null}{alert.product.name}{alert.variant.label ? <span className="font-medium text-neutral-500"> ({alert.variant.label})</span> : null}</Link></td>
      <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{formatInZone(alert.createdAt, organization.timezone)}</td>
      <td className="px-4 py-3 tabular-nums">{alert.variant.stockOnHand}</td>
      <td className="px-4 py-3 tabular-nums text-neutral-700">{alert._count.recipients}</td>
      <td className="px-4 py-3"><span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${alert.status === "OPEN" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-neutral-200 bg-neutral-50 text-neutral-500"}`}>{alert.status === "OPEN" ? "Waiting for you" : "Closed"}</span></td>
    </tr>
  )
  const table = (items: typeof alerts) => (
    <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-2.5">Product</th><th className="px-4 py-2.5">Back in stock</th><th className="px-4 py-2.5">In stock now</th><th className="px-4 py-2.5">People told</th><th className="px-4 py-2.5">Status</th></tr></thead>
        <tbody className="divide-y divide-[#EEF2FB]">{items.map(row)}</tbody>
      </table>
    </div>
  )

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/products" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to {organization.productLabelPlural.toLowerCase()}</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Stock alerts</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">When something that was sold out comes back and people are waiting for it, it appears here. When stock is marked Received, the people waiting for that exact version are emailed automatically. Anyone left over, or any stock added another way, waits here for you to choose and press Send.</p>
      </div>
      {alerts.length === 0 ? (
        <EmptyState icon={BellRing} title="No alerts yet" description="When you press Received on a sold-out product that customers asked about, an alert is created here for you to review." />
      ) : (
        <>
          {open.length > 0 && <section className="space-y-3"><h2 className="text-sm font-bold text-foreground">Waiting for you</h2>{table(open)}</section>}
          {closed.length > 0 && <section className="space-y-3"><h2 className="text-sm font-bold text-foreground">Closed</h2>{table(closed)}</section>}
        </>
      )}
    </div>
  )
}
