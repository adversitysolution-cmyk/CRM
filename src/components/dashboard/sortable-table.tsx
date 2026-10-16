"use client"

import * as React from "react"
import { ArrowDown, ArrowUp } from "lucide-react"

export type SortColumn<T> = {
  key: string
  label: string
  align?: "left" | "right"
  /** The value used for sorting; strings sort alphabetically and numbers by size. Empty values go last. */
  sortValue: (row: T) => string | number | null
  render: (row: T) => React.ReactNode
}

/** A small table whose headings sort it when clicked. Rows are plain data, so it works with any report. */
export function SortableTable<T>({ rows, columns, rowKey, initialSort, empty }: { rows: T[]; columns: SortColumn<T>[]; rowKey: (row: T) => string; initialSort?: { key: string; direction: "asc" | "desc" }; empty: string }) {
  const [sort, setSort] = React.useState(initialSort ?? null)
  const sorted = React.useMemo(() => {
    const column = columns.find((item) => item.key === sort?.key)
    if (!column || !sort) return rows
    return [...rows].sort((a, b) => {
      const left = column.sortValue(a)
      const right = column.sortValue(b)
      if (left === null && right === null) return 0
      if (left === null) return 1
      if (right === null) return -1
      const order = typeof left === "string" || typeof right === "string" ? String(left).localeCompare(String(right)) : left - right
      return sort.direction === "asc" ? order : -order
    })
  }, [rows, columns, sort])

  if (rows.length === 0) return <p className="text-xs text-neutral-500">{empty}</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-[#E5EBFA]">
      <table className="w-full text-left text-xs">
        <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={`px-3 py-2 ${column.align === "right" ? "text-right" : ""}`} aria-sort={sort?.key === column.key ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
                <button type="button" onClick={() => setSort((current) => (current?.key === column.key ? { key: column.key, direction: current.direction === "asc" ? "desc" : "asc" } : { key: column.key, direction: column.align === "right" ? "desc" : "asc" }))} className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide hover:text-foreground">
                  {column.label}
                  {sort?.key === column.key && (sort.direction === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EEF2FB] bg-white">
          {sorted.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => <td key={column.key} className={`px-3 py-2 ${column.align === "right" ? "text-right tabular-nums" : ""}`}>{column.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
