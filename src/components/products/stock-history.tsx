import { STOCK_REASONS, type StockReasonName } from "@/lib/stock"

export type MovementRow = { id: string; whenLabel: string; version: string; delta: number; after: number; reason: StockReasonName; note: string | null; who: string }

/** The stock log: what changed, by how much, why, and who did it. */
export function StockHistory({ rows, showVersion }: { rows: MovementRow[]; showVersion: boolean }) {
  if (rows.length === 0) return <p className="text-xs text-neutral-500">No stock changes yet. When you receive or sell items, each change appears here.</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-[#E5EBFA]">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500">
          <tr>
            <th className="px-3 py-2">When</th>
            {showVersion && <th className="px-3 py-2">Version</th>}
            <th className="px-3 py-2">Change</th>
            <th className="px-3 py-2">Reason</th>
            <th className="px-3 py-2">Now</th>
            <th className="px-3 py-2">By</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EEF2FB] bg-white">
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="whitespace-nowrap px-3 py-2 text-neutral-500">{row.whenLabel}</td>
              {showVersion && <td className="px-3 py-2 text-neutral-700">{row.version || "Standard"}</td>}
              <td className={`px-3 py-2 font-bold tabular-nums ${row.delta > 0 ? "text-emerald-700" : "text-red-700"}`}>{row.delta > 0 ? `+${row.delta}` : row.delta}</td>
              <td className="px-3 py-2 text-neutral-700">{STOCK_REASONS[row.reason].label}{row.note ? <span className="block text-[11px] text-neutral-400">{row.note}</span> : null}</td>
              <td className="px-3 py-2 tabular-nums text-neutral-700">{row.after}</td>
              <td className="px-3 py-2 text-neutral-600">{row.who}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
