import type { Metadata } from "next"
import Link from "next/link"
import { format } from "date-fns"
import { Trophy } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getWonLeads } from "@/lib/queries/customers"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Customers" }

function formatCurrency(amount: number | null) {
  if (amount === null) return "—"
  return `₹${amount.toLocaleString("en-IN")}`
}

export default async function CustomersPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)

  const customers = await getWonLeads(organization.id)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Customers</h1>
        <p className="mt-1 text-xs sm:text-sm text-neutral-600">
          Won leads — the profit you made. Each one automatically re-enters the pipeline for a repeat-business
          reconnect after {organization.reconnectIntervalDays} days.
        </p>
      </div>

      {customers.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No customers yet"
          description="Leads that reach a won stage in any pipeline show up here, separate from your working pipeline."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs">
          <table className="w-full text-sm">
            <thead className="border-b border-[#ECE9E2] bg-[#FAF8F5] text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Value</th>
                <th className="px-4 py-2.5">Latest quotation</th>
                <th className="px-4 py-2.5">Owner</th>
                <th className="px-4 py-2.5">Converted</th>
                <th className="px-4 py-2.5">Reconnect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E2]">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-[#FAF8F5]">
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/calls/${c.id}`} className="font-semibold text-neutral-900 hover:underline">
                      {c.name ?? "Unnamed lead"}
                    </Link>
                    <p className="text-[11px] text-neutral-500">{c.email ?? c.phone ?? "—"}</p>
                  </td>
                  <td className="px-4 py-3 text-neutral-800">{formatCurrency(c.value)}</td>
                  <td className="px-4 py-3 text-neutral-800">
                    {c.latestQuotation ? (
                      <span>
                        {c.latestQuotation.number} · {formatCurrency(c.latestQuotation.total)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-neutral-800">{c.assignedTo?.name ?? "Unassigned"}</td>
                  <td className="px-4 py-3 text-neutral-600">
                    {c.convertedAt ? format(c.convertedAt, "d MMM yyyy") : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {c.reconnectAt ? (
                      <span
                        className={
                          c.dueForReconnect
                            ? "inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                            : "text-neutral-600"
                        }
                      >
                        {c.dueForReconnect ? "Due now" : format(c.reconnectAt, "d MMM yyyy")}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
