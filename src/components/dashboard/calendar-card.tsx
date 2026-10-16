"use client"

import * as React from "react"
import Link from "next/link"
import { CalendarCheck, ChevronLeft, ChevronRight, Megaphone, PhoneCall, Video } from "lucide-react"
import type { CalendarEvent } from "@/lib/queries/dashboard"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const KIND = {
  meeting: { label: "Meeting", dot: "bg-brand", chip: "bg-brand-50 text-brand-700", icon: Video },
  followup: { label: "Follow-up", dot: "bg-amber-500", chip: "bg-amber-50 text-amber-700", icon: PhoneCall },
  campaign: { label: "Campaign", dot: "bg-slate-400", chip: "bg-slate-100 text-slate-700", icon: Megaphone },
} as const

const pad = (value: number) => String(value).padStart(2, "0")
const keyOf = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`

/** Month calendar with a list of what is planned on the chosen day. Every date comes from the server in the workspace's time zone. */
export function CalendarCard({ events, todayKey }: { events: CalendarEvent[]; todayKey: string }) {
  const [todayYear, todayMonth] = todayKey.split("-").map(Number)
  const [view, setView] = React.useState({ year: todayYear, month: todayMonth - 1 })
  const [selected, setSelected] = React.useState(todayKey)

  const byDay = React.useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const event of events) map.set(event.day, [...(map.get(event.day) ?? []), event])
    return map
  }, [events])

  // The server sends last month, this month and next month, so the arrows stop there.
  const offset = (view.year - todayYear) * 12 + (view.month - (todayMonth - 1))
  const first = new Date(Date.UTC(view.year, view.month, 1))
  const daysInMonth = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate()
  const leading = (first.getUTCDay() + 6) % 7
  const cells: (number | null)[] = [...Array(leading).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)]
  while (cells.length % 7) cells.push(null)

  const move = (step: number) => setView((current) => {
    const date = new Date(Date.UTC(current.year, current.month + step, 1))
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() }
  })

  const dayEvents = byDay.get(selected) ?? []
  const [, selectedMonth, selectedDay] = selected.split("-").map(Number)
  const heading = selected === todayKey ? "Planned for today" : `Planned for ${selectedDay} ${MONTHS[selectedMonth - 1]}`

  return (
    <section aria-label="Calendar" className="grid overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs lg:grid-cols-[minmax(0,380px)_1fr]">
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <button type="button" onClick={() => move(-1)} disabled={offset <= -1} aria-label="Previous month" className="flex size-8 items-center justify-center rounded-lg text-brand transition-colors hover:bg-brand-50 disabled:pointer-events-none disabled:opacity-30">
            <ChevronLeft className="size-4" />
          </button>
          <p className="text-sm font-bold text-foreground">{MONTHS[view.month]} {view.year}</p>
          <button type="button" onClick={() => move(1)} disabled={offset >= 1} aria-label="Next month" className="flex size-8 items-center justify-center rounded-lg text-brand transition-colors hover:bg-brand-50 disabled:pointer-events-none disabled:opacity-30">
            <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
          {WEEKDAYS.map((day) => <span key={day} className="py-1.5">{day}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {cells.map((day, index) => {
            if (!day) return <span key={`blank-${index}`} />
            const key = keyOf(view.year, view.month, day)
            const items = byDay.get(key) ?? []
            const kinds = [...new Set(items.map((item) => item.kind))]
            const isSelected = key === selected
            const isToday = key === todayKey
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                aria-label={`${day} ${MONTHS[view.month]}${items.length ? `, ${items.length} planned` : ""}`}
                aria-pressed={isSelected}
                className={`mx-auto flex h-11 w-11 flex-col items-center justify-center rounded-full text-sm transition-colors ${isSelected ? "bg-brand font-bold text-white" : isToday ? "bg-brand-50 font-bold text-brand-700 ring-1 ring-brand-200" : "font-medium text-foreground hover:bg-brand-50"}`}
              >
                <span>{day}</span>
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {kinds.slice(0, 3).map((kind) => <span key={kind} className={`size-1.5 rounded-full ${isSelected ? "bg-white" : KIND[kind].dot}`} />)}
                </span>
              </button>
            )
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-neutral-500">
          {(Object.keys(KIND) as (keyof typeof KIND)[]).map((kind) => (
            <span key={kind} className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${KIND[kind].dot}`} />{KIND[kind].label}</span>
          ))}
        </div>
      </div>

      <div className="border-t border-[#E5EBFA] bg-[#F8FAFF] p-5 sm:p-6 lg:border-l lg:border-t-0">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight text-foreground">{heading}</h2>
          <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-neutral-600 ring-1 ring-[#DCE3F5]">{dayEvents.length} {dayEvents.length === 1 ? "item" : "items"}</span>
        </div>
        {dayEvents.length ? (
          <ul className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
            {dayEvents.map((event) => {
              const Icon = KIND[event.kind].icon
              return (
                <li key={event.id}>
                  <Link href={event.href} className="flex items-center gap-3 rounded-xl border border-[#E5EBFA] bg-white p-3 transition-colors hover:border-brand-200 hover:bg-brand-50/40 focus-visible:outline-2 focus-visible:outline-brand">
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${KIND[event.kind].chip}`}><Icon className="size-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-foreground">{event.title}</span>
                      <span className="block truncate text-xs text-neutral-500">{event.detail}</span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-neutral-600">{event.time}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-[#C7D1EE] bg-white/60 px-4 text-center">
            <CalendarCheck className="size-8 text-brand-200" />
            <p className="mt-3 text-sm font-semibold text-foreground">Nothing planned for this day</p>
            <p className="mt-1 max-w-xs text-xs text-neutral-500">Meetings, follow-ups and scheduled campaigns will show up here.</p>
          </div>
        )}
      </div>
    </section>
  )
}
