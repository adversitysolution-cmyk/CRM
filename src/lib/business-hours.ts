import { addDays as addDaysToDate, formatDateInZone, zonedDayStartUtc } from "@/lib/timezone"

/**
 * When a company's team works. Pure code with no database, so the same rules run in settings screens, the WhatsApp
 * webhook and the scheduled jobs. Times are wall-clock times in the workspace time zone.
 */

export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const
export type DayKey = (typeof DAY_KEYS)[number]
export const DAY_LABEL: Record<DayKey, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" }

export type DayHours = { open: string; close: string } | null
export type BusinessHours = Record<DayKey, DayHours>

export const DEFAULT_HOURS: BusinessHours = {
  mon: { open: "09:00", close: "19:00" },
  tue: { open: "09:00", close: "19:00" },
  wed: { open: "09:00", close: "19:00" },
  thu: { open: "09:00", close: "19:00" },
  fri: { open: "09:00", close: "19:00" },
  sat: { open: "09:00", close: "19:00" },
  sun: null,
}

export function toMinutes(time: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time.trim())
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

/** What was stored, made safe. Anything that is not a valid week means "no hours set", which the rest of the code reads as always open. */
export function parseBusinessHours(raw: unknown): BusinessHours | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null
  const out = {} as BusinessHours
  for (const key of DAY_KEYS) {
    const day = (raw as Record<string, unknown>)[key]
    if (day === null || day === undefined) {
      out[key] = null
      continue
    }
    if (typeof day !== "object") return null
    const { open, close } = day as Record<string, unknown>
    if (typeof open !== "string" || typeof close !== "string") return null
    const from = toMinutes(open)
    const to = toMinutes(close)
    if (from === null || to === null || to <= from) return null
    out[key] = { open: open.trim().padStart(5, "0"), close: close.trim().padStart(5, "0") }
  }
  return out
}

/** A week with every day closed is never open, which would hold every overnight message forever. Settings refuse to save one. */
export function hasOpenDay(hours: BusinessHours): boolean {
  return DAY_KEYS.some((key) => hours[key] !== null)
}

function dayKeyOf(dateString: string): DayKey {
  const [year, month, day] = dateString.split("-").map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay() // 0 = Sunday
  return DAY_KEYS[(weekday + 6) % 7]
}

/** The opening and closing moments of one local calendar day, or null if the team is closed that day. */
export function windowOnDate(hours: BusinessHours, timeZone: string, dateString: string): { open: Date; close: Date } | null {
  const day = hours[dayKeyOf(dateString)]
  if (!day) return null
  const start = zonedDayStartUtc(dateString, timeZone).getTime()
  return { open: new Date(start + toMinutes(day.open)! * 60_000), close: new Date(start + toMinutes(day.close)! * 60_000) }
}

/** No hours set means the team is always reachable. */
export function isOpenAt(hours: BusinessHours | null, timeZone: string, at: Date): boolean {
  if (!hours) return true
  const window = windowOnDate(hours, timeZone, formatDateInZone(at, timeZone))
  return !!window && at >= window.open && at < window.close
}

/** `at` itself if the team is open then, otherwise the next moment it opens. Null only if the week has no open day. */
export function nextOpeningAt(hours: BusinessHours | null, timeZone: string, at: Date): Date | null {
  if (!hours) return at
  const today = formatDateInZone(at, timeZone)
  for (let offset = 0; offset <= 8; offset++) {
    const window = windowOnDate(hours, timeZone, addDaysToDate(today, offset))
    if (!window) continue
    if (at >= window.open && at < window.close) return at
    if (window.open > at) return window.open
  }
  return null
}

/** The moment the current opening period ends, for an instant when the team is open. */
export function closingAfter(hours: BusinessHours, timeZone: string, at: Date): Date | null {
  const window = windowOnDate(hours, timeZone, formatDateInZone(at, timeZone))
  return window && at >= window.open && at < window.close ? window.close : null
}

/** How long someone waited, counting only the time the team was open. Used to judge response times fairly: a message at 10 pm is not "late" at 9:01 am. */
export function workingWaitMinutes(hours: BusinessHours | null, timeZone: string, since: Date, now: Date): number {
  if (now <= since) return 0
  if (!hours || !hasOpenDay(hours)) return Math.round((now.getTime() - since.getTime()) / 60_000)
  let total = 0
  let day = formatDateInZone(since, timeZone)
  const lastDay = formatDateInZone(now, timeZone)
  for (let guard = 0; guard < 400 && day <= lastDay; guard++) {
    const window = windowOnDate(hours, timeZone, day)
    if (window) {
      const start = Math.max(window.open.getTime(), since.getTime())
      const end = Math.min(window.close.getTime(), now.getTime())
      if (end > start) total += end - start
    }
    day = addDaysToDate(day, 1)
  }
  return Math.round(total / 60_000)
}

/** Adds working time: minutes that pass while the team is closed do not count. With no hours set it is plain addition. */
export function addWorkingMinutes(hours: BusinessHours | null, timeZone: string, from: Date, minutes: number): Date {
  if (!hours || !hasOpenDay(hours)) return new Date(from.getTime() + minutes * 60_000)
  let at = from
  let left = minutes
  for (let guard = 0; guard < 60; guard++) {
    const start = nextOpeningAt(hours, timeZone, at)
    if (!start) break
    const close = closingAfter(hours, timeZone, start)
    if (!close) break
    const room = (close.getTime() - start.getTime()) / 60_000
    if (left <= room) return new Date(start.getTime() + left * 60_000)
    left -= room
    at = new Date(close.getTime() + 1)
  }
  return new Date(from.getTime() + minutes * 60_000)
}

/** "9:15 am" in the workspace time zone. */
export function formatClock(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }).format(date).replace(/\s?(am|pm)/i, (_, ampm: string) => ` ${ampm.toLowerCase()}`)
}

/** "9:00 am today", "9:00 am tomorrow" or "9:00 am on Monday", for the message a customer reads. */
export function describeOpening(opening: Date, now: Date, timeZone: string): string {
  const today = formatDateInZone(now, timeZone)
  const day = formatDateInZone(opening, timeZone)
  if (day === today) return `${formatClock(opening, timeZone)} today`
  if (day === addDaysToDate(today, 1)) return `${formatClock(opening, timeZone)} tomorrow`
  const weekday = new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "long" }).format(opening)
  return `${formatClock(opening, timeZone)} on ${weekday}`
}

/** One line per run of days with the same hours, for settings and the lead page: "Mon–Sat 9:00 am – 7:00 pm, Sun closed". */
export function summariseHours(hours: BusinessHours | null): string {
  if (!hours) return "Always open"
  const show = (time: string) => {
    const [h, m] = time.split(":").map(Number)
    return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`
  }
  const label = (day: DayHours) => (day ? `${show(day.open)} – ${show(day.close)}` : "closed")
  const short = (key: DayKey) => DAY_LABEL[key].slice(0, 3)
  const parts: string[] = []
  let index = 0
  while (index < DAY_KEYS.length) {
    let end = index
    while (end + 1 < DAY_KEYS.length && label(hours[DAY_KEYS[end + 1]]) === label(hours[DAY_KEYS[index]])) end++
    const range = end === index ? short(DAY_KEYS[index]) : `${short(DAY_KEYS[index])}–${short(DAY_KEYS[end])}`
    parts.push(`${range} ${label(hours[DAY_KEYS[index]])}`)
    index = end + 1
  }
  return parts.join(", ")
}

export const DEFAULT_AFTER_HOURS_REPLY = "Thanks for writing to {company}! We are closed right now. A member of our team will reply at {opens}."

/** Fills {company} and {opens} in the after-hours message. */
export function renderAfterHoursReply(template: string | null | undefined, values: { company: string; opens: string }): string {
  const text = template?.trim() ? template : DEFAULT_AFTER_HOURS_REPLY
  return text.replaceAll("{company}", values.company).replaceAll("{opens}", values.opens).slice(0, 1000)
}
