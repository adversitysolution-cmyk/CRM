"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CalendarDays, Clock3, Plus, Trash2 } from "lucide-react"
import { saveMeetingAvailability } from "@/actions/meeting-availability"
import { minuteLabel, validateAvailability } from "@/lib/meeting-availability"

type Window = { startMinute: number; endMinute: number }
type WeeklyWindow = Window & { dayOfWeek: number }
type Exception = { localDate: string; windows: Window[] }
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const TIMEZONES = ["Asia/Kolkata", "UTC", "Asia/Dubai", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney"]

function toMinute(value: string) {
  const [hour, minute] = value.split(":").map(Number)
  return hour * 60 + minute
}

function TimeInput({ value, onChange, end = false }: { value: number; onChange: (value: number) => void; end?: boolean }) {
  return <input aria-label={end ? "End time" : "Start time"} type="time" value={minuteLabel(value)} onChange={(event) => onChange(toMinute(event.target.value))} className="h-10 rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm text-foreground focus:border-brand focus:outline-none" />
}

export function MeetingAvailabilityEditor({ timezone: initialTimezone, initialWindows, initialExceptions }: { timezone: string; initialWindows: WeeklyWindow[]; initialExceptions: Exception[] }) {
  const router = useRouter()
  const [timezone, setTimezone] = React.useState(initialTimezone)
  const [windows, setWindows] = React.useState<WeeklyWindow[]>(initialWindows)
  const [exceptions, setExceptions] = React.useState<Exception[]>(initialExceptions)
  const [pending, startTransition] = React.useTransition()

  function updateWindow(index: number, value: Partial<WeeklyWindow>) {
    setWindows((current) => current.map((window, at) => at === index ? { ...window, ...value } : window))
  }
  function updateException(index: number, value: Partial<Exception>) {
    setExceptions((current) => current.map((exception, at) => at === index ? { ...exception, ...value } : exception))
  }
  const sortedExceptions = [...exceptions].sort((a, b) => a.localDate.localeCompare(b.localDate))

  function save() {
    const payload = { timezone, windows, exceptions }
    const error = validateAvailability(payload)
    if (error) { toast.error(error); return }
    startTransition(async () => {
      const result = await saveMeetingAvailability(payload)
      if (!result.ok) { toast.error(result.message ?? "Could not save availability"); return }
      toast.success("Availability saved")
      router.refresh()
    })
  }

  return <div className="mx-auto max-w-5xl space-y-6 pb-16">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE5F7] pb-5">
      <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">Conversations / Meetings</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground">Your availability</h1><p className="mt-2 text-sm text-neutral-600">Set the hours you can meet. Dates you close or change below override your weekly schedule.</p></div>
      <button type="button" disabled={pending} onClick={save} className="h-10 rounded-xl bg-brand px-5 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Saving…" : "Save availability"}</button>
    </div>

    <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
      <div className="mb-5 flex items-center gap-2"><Clock3 className="size-4 text-neutral-600" /><h2 className="text-base font-bold text-foreground">Weekly hours</h2></div>
      <label className="mb-5 block max-w-sm text-xs font-semibold text-neutral-600">Your time zone
        <input list="meeting-timezones" value={timezone} onChange={(event) => setTimezone(event.target.value)} className="mt-2 block h-10 w-full rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm text-foreground" />
        <datalist id="meeting-timezones">{TIMEZONES.map((zone) => <option key={zone} value={zone} />)}</datalist>
      </label>
      <div className="divide-y divide-[#E9EEFC]">
        {DAYS.map((day, dayOfWeek) => {
          const dayWindows = windows.map((window, index) => ({ window, index })).filter(({ window }) => window.dayOfWeek === dayOfWeek)
          return <div key={day} className="grid gap-3 py-4 sm:grid-cols-[9rem_1fr] sm:items-start">
            <div><p className="pt-2 text-sm font-semibold text-foreground">{day}</p><p className="text-xs text-neutral-500">{dayWindows.length ? "Available" : "Unavailable"}</p></div>
            <div className="space-y-2">
              {dayWindows.map(({ window, index }) => <div key={index} className="flex flex-wrap items-center gap-2">
                <TimeInput value={window.startMinute} onChange={(value) => updateWindow(index, { startMinute: value })} /><span className="text-xs text-neutral-500">to</span><TimeInput end value={window.endMinute} onChange={(value) => updateWindow(index, { endMinute: value })} />
                <button type="button" aria-label={`Remove ${day} hours`} onClick={() => setWindows((current) => current.filter((_, at) => at !== index))} className="rounded-lg p-2 text-neutral-500 hover:bg-[#ECF1FF] hover:text-red-700"><Trash2 className="size-4" /></button>
              </div>)}
              <button type="button" onClick={() => setWindows((current) => [...current, { dayOfWeek, startMinute: 9 * 60, endMinute: 17 * 60 }])} className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 hover:text-neutral-950"><Plus className="size-3.5" /> Add hours</button>
            </div>
          </div>
        })}
      </div>
    </section>

    <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
      <div className="mb-2 flex items-center gap-2"><CalendarDays className="size-4 text-neutral-600" /><h2 className="text-base font-bold text-foreground">Date exceptions</h2></div>
      <p className="mb-5 text-xs text-neutral-500">Block a day off or use custom hours for one date. Each date replaces its regular weekly hours.</p>
      <div className="space-y-3">{exceptions.map((exception, index) => <div key={index} className="rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-4">
        <div className="flex flex-wrap items-center gap-3"><input aria-label="Exception date" type="date" value={exception.localDate} onChange={(event) => updateException(index, { localDate: event.target.value })} className="h-10 rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm" />
          <select aria-label="Exception type" value={exception.windows.length ? "custom" : "closed"} onChange={(event) => updateException(index, { windows: event.target.value === "closed" ? [] : [{ startMinute: 9 * 60, endMinute: 17 * 60 }] })} className="h-10 rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm"><option value="closed">Unavailable all day</option><option value="custom">Custom hours</option></select>
          <button type="button" aria-label="Remove date exception" onClick={() => setExceptions((current) => current.filter((_, at) => at !== index))} className="ml-auto rounded-lg p-2 text-neutral-500 hover:bg-white hover:text-red-700"><Trash2 className="size-4" /></button>
        </div>
        {exception.windows.length > 0 && <div className="mt-3 space-y-2">{exception.windows.map((window, windowIndex) => <div key={windowIndex} className="flex flex-wrap items-center gap-2">
          <TimeInput value={window.startMinute} onChange={(value) => updateException(index, { windows: exception.windows.map((item, at) => at === windowIndex ? { ...item, startMinute: value } : item) })} /><span className="text-xs text-neutral-500">to</span><TimeInput end value={window.endMinute} onChange={(value) => updateException(index, { windows: exception.windows.map((item, at) => at === windowIndex ? { ...item, endMinute: value } : item) })} />
          <button type="button" aria-label="Remove custom hours" onClick={() => updateException(index, { windows: exception.windows.filter((_, at) => at !== windowIndex) })} className="rounded-lg p-2 text-neutral-500 hover:bg-white hover:text-red-700"><Trash2 className="size-4" /></button>
        </div>)}<button type="button" onClick={() => updateException(index, { windows: [...exception.windows, { startMinute: 9 * 60, endMinute: 17 * 60 }] })} className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700"><Plus className="size-3.5" /> Add hours</button></div>}
      </div>)}</div>
      <button type="button" onClick={() => setExceptions((current) => [...current, { localDate: "", windows: [] }])} className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#C7D1EE] px-3 text-xs font-semibold text-neutral-800 hover:bg-[#F5F8FF]"><Plus className="size-3.5" /> Add date exception</button>
    </section>

    <section className="rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-5"><h2 className="text-sm font-bold text-foreground">Schedule preview</h2><p className="mt-1 text-xs text-neutral-500">Shown in {timezone}. Bookable slots will also account for meeting duration, buffers, notice, and existing appointments when booking is enabled.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">{DAYS.map((day, dayOfWeek) => <div key={day} className="flex justify-between gap-3 rounded-lg bg-white px-3 py-2 text-xs"><span className="font-semibold text-neutral-800">{day}</span><span className="text-right text-neutral-600">{windows.filter((window) => window.dayOfWeek === dayOfWeek).sort((a, b) => a.startMinute - b.startMinute).map((window) => `${minuteLabel(window.startMinute)}–${minuteLabel(window.endMinute)}`).join(", ") || "Closed"}</span></div>)}</div>
      {sortedExceptions.length > 0 && <p className="mt-3 text-xs text-neutral-600">Exceptions: {sortedExceptions.map((exception) => `${exception.localDate || "Choose date"} (${exception.windows.length ? exception.windows.map((window) => `${minuteLabel(window.startMinute)}–${minuteLabel(window.endMinute)}`).join(", ") : "closed"})`).join(" · ")}</p>}
    </section>
  </div>
}
