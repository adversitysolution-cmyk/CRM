"use client"

import { usePathname, useRouter } from "next/navigation"
import { DateRangePicker } from "@/components/date-range-picker"
import { addDays } from "@/lib/timezone"

/** Picks the dates for the Sales and stock page, with shortcuts for the usual ones. */
export function InsightsRange({ from, to, today }: { from: string; to: string; today: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const go = (start: string, end: string) => router.push(`${pathname}?from=${start}&to=${end}`)
  const shortcuts: [string, string, string][] = [
    ["7 days", addDays(today, -6), today],
    ["30 days", addDays(today, -29), today],
    ["This month", `${today.slice(0, 8)}01`, today],
    ["90 days", addDays(today, -89), today],
  ]
  return (
    <div className="flex flex-wrap items-center gap-2">
      {shortcuts.map(([label, start, end]) => (
        <button key={label} type="button" onClick={() => go(start, end)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${from === start && to === end ? "border-brand bg-brand text-white" : "border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF]"}`}>{label}</button>
      ))}
      <DateRangePicker from={from} to={to} onChange={(start, end) => start && end && go(start, end)} />
    </div>
  )
}
