"use client"

import * as React from "react"
import Link from "next/link"
import { Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SoldDialog, type SaleVersion } from "@/components/products/sold-dialog"

export type InterestedRow = { id: string; leadId: string; name: string; contact: string; wants: string; wantedVariantIds: string[]; since: string; waiting: boolean }

/** Who is interested in this product, first in line first. "Sold to this person" records the sale, lowers the stock and takes them off the list. */
export function InterestList({ rows, total, productName, versions }: { rows: InterestedRow[]; total: number; productName: string; versions: SaleVersion[] }) {
  const [query, setQuery] = React.useState("")
  const [selling, setSelling] = React.useState<InterestedRow | null>(null)

  if (rows.length === 0) return <p className="text-xs text-neutral-500">Nobody has asked about this yet. When you add a customer, or import a list, you can link the products they asked about.</p>
  const needle = query.trim().toLowerCase()
  const shown = needle ? rows.filter((row) => `${row.name} ${row.contact}`.toLowerCase().includes(needle)) : rows

  return (
    <div className="space-y-3">
      {rows.length > 5 && (
        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-neutral-400" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search these people…" aria-label="Search interested people" className="h-9 rounded-xl border-[#C7D1EE] bg-white pl-9 text-xs" />
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-[#E5EBFA]">
        <table className="w-full min-w-[600px] text-left text-xs">
          <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500">
            <tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Wants</th><th className="px-3 py-2">Asked on</th><th className="px-3 py-2" /><th className="px-3 py-2" /></tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2FB] bg-white">
            {shown.map((row) => (
              <tr key={row.id}>
                <td className="px-3 py-2 tabular-nums text-neutral-400">{rows.indexOf(row) + 1}</td>
                <td className="px-3 py-2"><Link href={`/dashboard/calls/${row.leadId}`} className="font-semibold text-foreground hover:underline">{row.name}</Link>{row.contact ? <span className="block text-[11px] text-neutral-400">{row.contact}</span> : null}</td>
                <td className="px-3 py-2 text-neutral-700">{row.wants}</td>
                <td className="whitespace-nowrap px-3 py-2 text-neutral-500">{row.since}</td>
                <td className="px-3 py-2 text-right">{row.waiting ? <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Waiting</span> : <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Can buy now</span>}</td>
                <td className="px-3 py-2 text-right"><Button type="button" variant="outline" size="sm" onClick={() => setSelling(row)} className="h-8 rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold hover:bg-[#ECF1FF]">Sold to this person</Button></td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-neutral-500">Nobody matches “{query}”.</td></tr>}
          </tbody>
        </table>
      </div>
      {total > rows.length && <p className="text-[11px] text-neutral-500">Showing the first {rows.length} of {total}.</p>}

      <SoldDialog
        open={!!selling}
        onOpenChange={(next) => !next && setSelling(null)}
        productName={productName}
        versions={versions}
        defaultVersionId={selling && selling.wantedVariantIds.length === 1 ? selling.wantedVariantIds[0] : null}
        customer={selling ? { id: selling.leadId, name: selling.name, contact: selling.contact } : null}
      />
    </div>
  )
}
