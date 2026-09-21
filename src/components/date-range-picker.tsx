"use client"

import * as React from "react"
import { CalendarIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { addDays } from "@/lib/timezone"

function toDate(value: string | undefined): Date | undefined {
  if (!value) return undefined
  const [y, m, d] = value.split("-").map(Number)
  return new Date(y, m - 1, d)
}

function toDateString(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function DateRangePicker({
  from,
  to,
  onChange,
}: {
  from?: string
  to?: string
  onChange: (from: string | undefined, to: string | undefined) => void
}) {
  const [open, setOpen] = React.useState(false)
  const range: DateRange | undefined = React.useMemo(
    () => ({ from: toDate(from), to: toDate(to) }),
    [from, to]
  )

  const today = toDateString(new Date())

  function applyPreset(preset: "today" | "7d" | "30d" | "month") {
    if (preset === "today") {
      onChange(today, today)
    } else if (preset === "7d") {
      onChange(addDays(today, -6), today)
    } else if (preset === "30d") {
      onChange(addDays(today, -29), today)
    } else if (preset === "month") {
      const now = new Date()
      const first = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`
      onChange(first, today)
    }
    setOpen(false)
  }

  const label =
    from && to
      ? `${from} – ${to}`
      : from
        ? `From ${from}`
        : to
          ? `Until ${to}`
          : "All time"

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="justify-start gap-2 font-normal">
          <CalendarIcon className="size-4" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <div className="flex flex-col sm:flex-row">
          <div className="flex flex-col gap-1 border-b p-2 sm:border-r sm:border-b-0">
            <Button variant="ghost" size="sm" className="justify-start" onClick={() => applyPreset("today")}>
              Today
            </Button>
            <Button variant="ghost" size="sm" className="justify-start" onClick={() => applyPreset("7d")}>
              Last 7 days
            </Button>
            <Button variant="ghost" size="sm" className="justify-start" onClick={() => applyPreset("30d")}>
              Last 30 days
            </Button>
            <Button variant="ghost" size="sm" className="justify-start" onClick={() => applyPreset("month")}>
              This month
            </Button>
          </div>
          <Calendar
            mode="range"
            selected={range}
            onSelect={(r) => {
              onChange(
                r?.from ? toDateString(r.from) : undefined,
                r?.to ? toDateString(r.to) : undefined
              )
            }}
            numberOfMonths={2}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
