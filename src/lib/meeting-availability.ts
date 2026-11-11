import { z } from "zod"

const windowSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
})

export const availabilityWindowSchema = windowSchema.refine((window) => window.startMinute < window.endMinute, "End time must be after start time")

export const dateExceptionSchema = z.object({
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  windows: z.array(windowSchema.omit({ dayOfWeek: true }).refine((window) => window.startMinute < window.endMinute)).max(8),
})

export const meetingAvailabilitySchema = z.object({
  timezone: z.string().min(1).max(80),
  windows: z.array(availabilityWindowSchema).max(50),
  exceptions: z.array(dateExceptionSchema).max(60),
})

type Window = { startMinute: number; endMinute: number }

export function validTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

export function windowsDoNotOverlap(windows: Window[]) {
  const sorted = [...windows].sort((a, b) => a.startMinute - b.startMinute)
  return sorted.every((window, index) => index === 0 || sorted[index - 1].endMinute <= window.startMinute)
}

export function validateAvailability(input: z.infer<typeof meetingAvailabilitySchema>) {
  if (!validTimezone(input.timezone)) return "Choose a valid time zone"
  for (let day = 0; day < 7; day++) {
    if (!windowsDoNotOverlap(input.windows.filter((window) => window.dayOfWeek === day))) {
      return "Availability windows cannot overlap"
    }
  }
  const dates = new Set<string>()
  for (const exception of input.exceptions) {
    const date = new Date(`${exception.localDate}T00:00:00Z`)
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== exception.localDate) return "Choose a valid exception date"
    if (dates.has(exception.localDate)) return "Each exception date can appear only once"
    dates.add(exception.localDate)
    if (!windowsDoNotOverlap(exception.windows)) return "Exception windows cannot overlap"
  }
  return null
}

export function minuteLabel(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`
}
