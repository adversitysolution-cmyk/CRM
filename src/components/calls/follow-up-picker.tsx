"use client"

import * as React from "react"
import { CalendarClock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { format } from "date-fns"

const TIME_SLOTS = Array.from({ length: 24 * 2 }, (_, i) => {
  const hours = Math.floor(i / 2)
  const minutes = i % 2 === 0 ? "00" : "30"
  return `${String(hours).padStart(2, "0")}:${minutes}`
})

function combine(date: Date, time: string): Date {
  const [h, m] = time.split(":").map(Number)
  const combined = new Date(date)
  combined.setHours(h, m, 0, 0)
  return combined
}

/** Calendar + time-slot picker for scheduling a follow-up. Renders a hidden ISO input under `name` for form submission. */
export function FollowUpPicker({ name, required, defaultDays }: { name: string; required?: boolean; /** Pre-select this many days from today. */ defaultDays?: number | null }) {
  const [open, setOpen] = React.useState(false)
  const [date, setDate] = React.useState<Date | undefined>(() => (defaultDays ? new Date(Date.now() + defaultDays * 86_400_000) : undefined))
  const [time, setTime] = React.useState("10:00")

  const value = date ? combine(date, time) : null

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={value ? value.toISOString() : ""} required={required && !value} />
      <div className="flex gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="h-10 flex-1 justify-start gap-2 rounded-xl border-[#C7D1EE] bg-white text-xs font-normal text-foreground"
            >
              <CalendarClock className="size-3.5 text-neutral-500" />
              {date ? format(date, "MMM d, yyyy") : "Pick a date"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={date}
              onSelect={(d) => {
                setDate(d)
                if (d) setOpen(false)
              }}
              disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
              autoFocus
            />
          </PopoverContent>
        </Popover>

        <Select value={time} onValueChange={setTime}>
          <SelectTrigger className="h-10 w-28 rounded-xl border-[#C7D1EE] bg-white text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-64">
            {TIME_SLOTS.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
