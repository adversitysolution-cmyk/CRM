/**
 * Finds the UTC instant that corresponds to 00:00:00 local time on `dateString`
 * (YYYY-MM-DD) in the given IANA time zone. Re-checks the offset once after the
 * first guess so days that cross a daylight-saving transition resolve correctly.
 */
export function zonedDayStartUtc(dateString: string, timeZone: string): Date {
  const [year, month, day] = dateString.split("-").map(Number)
  if (!year || !month || !day) {
    throw new Error(`Invalid date string: ${dateString}`)
  }

  // First guess: treat the wall-clock time as if it were UTC.
  const guess = Date.UTC(year, month - 1, day, 0, 0, 0)
  const offsetMs = getOffsetMs(guess, timeZone)
  let result = guess - offsetMs

  // Re-check: the offset can change across the transition itself.
  const offsetMs2 = getOffsetMs(result, timeZone)
  if (offsetMs2 !== offsetMs) {
    result = guess - offsetMs2
  }

  return new Date(result)
}

function getOffsetMs(utcMs: number, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
  const parts = dtf.formatToParts(new Date(utcMs))
  const map: Record<string, string> = {}
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = part.value
  }
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour === "24" ? "0" : map.hour),
    Number(map.minute),
    Number(map.second)
  )
  return asUtc - utcMs
}

export function addDays(dateString: string, days: number): string {
  const [year, month, day] = dateString.split("-").map(Number)
  const d = new Date(Date.UTC(year, month - 1, day))
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Formats a UTC Date for display in the company's time zone, e.g. "21 Sep 2026, 3:45 PM". */
export function formatInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date)
}

export function formatDateInZone(date: Date, timeZone: string): string {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  return dtf.format(date) // en-CA gives yyyy-mm-dd
}

export function formatTimeInZone(date: Date, timeZone: string): string {
  const dtf = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
  return dtf.format(date)
}

/**
 * Resolves an inclusive [from, to] date-range filter (YYYY-MM-DD, in the company's
 * time zone, or full ISO timestamps) into UTC bounds for a Prisma `receivedAt` filter.
 */
export function resolveDateRange(
  from: string | null | undefined,
  to: string | null | undefined,
  timeZone: string
): { gte?: Date; lt?: Date } {
  const range: { gte?: Date; lt?: Date } = {}
  const isPlainDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)

  if (from) {
    range.gte = isPlainDate(from) ? zonedDayStartUtc(from, timeZone) : new Date(from)
  }
  if (to) {
    range.lt = isPlainDate(to)
      ? zonedDayStartUtc(addDays(to, 1), timeZone)
      : new Date(to)
  }
  return range
}

/** "Oct 11, 2026 · 3:43 PM" in the given time zone. Used on the lead page so every time agrees with the workspace clock. */
export function formatStamp(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(date)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ""
  return `${get("month")} ${get("day")}, ${get("year")} · ${get("hour")}:${get("minute")} ${get("dayPeriod")}`
}

/** "Oct 13" in the given time zone. */
export function formatDayShort(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(date)
}
