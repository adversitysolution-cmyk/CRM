/** How quickly customers were answered, from the REPLIED and REPLY_OVERDUE lines on lead timelines. Pure, so the maths can be tested. */

export type ResponseEvent = { type: "REPLIED" | "REPLY_OVERDUE"; minutes: number | null }

export type ResponseSummary = {
  answered: number
  /** Average and middle (median) wait before an answer, in working minutes. Null when nobody was answered. */
  averageMinutes: number | null
  medianMinutes: number | null
  /** Answers given within the company's target. */
  withinTarget: number
  withinTargetPercent: number | null
  /** Times a customer waited past the target with no answer. */
  late: number
}

export function summariseResponses(events: ResponseEvent[], targetMinutes: number): ResponseSummary {
  const waits = events.filter((event) => event.type === "REPLIED" && event.minutes !== null).map((event) => event.minutes as number).sort((a, b) => a - b)
  const answered = waits.length
  const withinTarget = waits.filter((minutes) => minutes <= targetMinutes).length
  const middle = answered ? (answered % 2 ? waits[(answered - 1) / 2] : (waits[answered / 2 - 1] + waits[answered / 2]) / 2) : null
  return {
    answered,
    averageMinutes: answered ? Math.round(waits.reduce((sum, minutes) => sum + minutes, 0) / answered) : null,
    medianMinutes: middle === null ? null : Math.round(middle),
    withinTarget,
    withinTargetPercent: answered ? Math.round((withinTarget / answered) * 100) : null,
    late: events.filter((event) => event.type === "REPLY_OVERDUE").length,
  }
}

/** "9 min", "2 h 5 min", "1 day 3 h", or a dash when there is nothing to show. */
export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return "–"
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`
  const days = Math.floor(hours / 24)
  return hours % 24 ? `${days} d ${hours % 24} h` : `${days} d`
}
