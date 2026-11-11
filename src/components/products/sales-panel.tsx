import Link from "next/link"
import { formatINR } from "@/lib/currency"
import { saleRevenue, summarizeSales } from "@/lib/sales"

export type SaleLine = { id: string; whenLabel: string; version: string; quantity: number; unitPrice: number | null; unitCost: number | null; leadId: string | null; buyer: string }

const money = (amount: number) => formatINR(amount, { maximumFractionDigits: 0 })

/** What was sold, for how much, and to whom, with income split between customers in LeadHub and everyone else. */
export function SalesPanel({ lines, totals }: { lines: SaleLine[]; totals: { quantity: number; unitPrice: number | null; unitCost: number | null; fromCrm: boolean }[] }) {
  if (totals.length === 0) return <p className="text-xs text-neutral-500">No sales recorded yet. Press <strong>Sold</strong> in the Stock section when you sell one, or <strong>Sold to this person</strong> in the Interested list.</p>
  const sum = summarizeSales(totals)
  const stat = (label: string, value: string, hint?: string) => (
    <div className="rounded-xl border border-[#E5EBFA] bg-[#F8FAFF] px-3 py-2.5">
      <p className="text-lg font-extrabold tabular-nums text-foreground">{value}</p>
      <p className="text-[11px] font-semibold text-neutral-500">{label}</p>
      {hint && <p className="text-[10px] text-neutral-400">{hint}</p>}
    </div>
  )
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stat("Sold", `${sum.units} ${sum.units === 1 ? "unit" : "units"}`)}
        {stat("Income", money(sum.revenue), sum.unpriced ? `${sum.unpriced} sale${sum.unpriced === 1 ? "" : "s"} had no price` : undefined)}
        {stat("From customers in LeadHub", money(sum.crmRevenue), `${money(sum.otherRevenue)} from everyone else`)}
        {stat("Profit", money(sum.profit), sum.profitIsComplete ? undefined : "Counts only sales with a cost set")}
      </div>
      <div className="overflow-x-auto rounded-xl border border-[#E5EBFA]">
        <table className="w-full min-w-[620px] text-left text-xs">
          <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Version</th><th className="px-3 py-2">Qty</th><th className="px-3 py-2">Price each</th><th className="px-3 py-2">Total</th><th className="px-3 py-2">Buyer</th></tr></thead>
          <tbody className="divide-y divide-[#EEF2FB] bg-white">
            {lines.map((line) => {
              const total = saleRevenue(line)
              return (
                <tr key={line.id}>
                  <td className="whitespace-nowrap px-3 py-2 text-neutral-500">{line.whenLabel}</td>
                  <td className="px-3 py-2 text-neutral-700">{line.version || "Standard"}</td>
                  <td className="px-3 py-2 tabular-nums">{line.quantity}</td>
                  <td className="px-3 py-2 tabular-nums text-neutral-700">{line.unitPrice === null ? <span className="text-neutral-400">Not entered</span> : money(line.unitPrice)}</td>
                  <td className="px-3 py-2 font-semibold tabular-nums text-foreground">{total === null ? "—" : money(total)}</td>
                  <td className="px-3 py-2">{line.leadId ? <Link href={`/dashboard/calls/${line.leadId}`} className="font-semibold text-foreground hover:underline">{line.buyer}</Link> : <span className="text-neutral-600">{line.buyer || "Someone else"}</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
