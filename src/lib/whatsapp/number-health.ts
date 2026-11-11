/**
 * Whether a WhatsApp number is healthy, from what Meta reports and what our own sending shows. Pure code, so the dashboard, the
 * campaign check and the journey step all judge a number the same way.
 *
 * "good": send as usual. "watch": something is slipping, so go gently. "protect": offers and other marketing messages stop until it recovers;
 * replies and service messages still go. Meta lowers a number's daily limit, and can restrict it, when people block or report it.
 */

export type HealthLevel = "good" | "watch" | "protect"

export type HealthInputs = {
  /** Meta's rating: GREEN, YELLOW or RED. Null when it has not been reported. */
  quality: string | null
  /** Marketing messages sent in the last 7 days. */
  marketingSent7d: number
  /** People who replied STOP in the last 7 days. */
  optOuts7d: number
  /** Messages sent in the last 7 days, and how many failed for a reason other than "not on WhatsApp". */
  sent7d: number
  failed7d: number
  /** A quality event of this kind arrived within the last 7 days. */
  recentEvent: "FLAGGED" | "DOWNGRADE" | "OTHER" | null
}

export type Health = { level: HealthLevel; reasons: string[]; advice: string[]; optOutRate: number | null; failureRate: number | null }

const MIN_MARKETING = 30
const MIN_SENT = 40

export function assessHealth(input: HealthInputs): Health {
  const optOutRate = input.marketingSent7d >= MIN_MARKETING ? input.optOuts7d / input.marketingSent7d : null
  const failureRate = input.sent7d >= MIN_SENT ? input.failed7d / input.sent7d : null
  const quality = input.quality?.toUpperCase() ?? null
  const reasons: string[] = []
  const advice: string[] = []
  let level = "good" as HealthLevel
  const raise = (to: HealthLevel) => { if (to === "protect" || level === "good") level = to }

  if (quality === "RED") { raise("protect"); reasons.push("Meta rates this number's quality as low (red)."); advice.push("Stop offers for now and only reply to people who write to you. Quality recovers after a few days without complaints.") }
  else if (quality === "YELLOW") { raise("watch"); reasons.push("Meta rates this number's quality as medium (yellow).") }
  if (input.recentEvent === "DOWNGRADE" || input.recentEvent === "FLAGGED") { raise("watch"); reasons.push("Meta flagged or lowered this number in the last 7 days.") }
  if (optOutRate !== null && optOutRate >= 0.03) { raise("protect"); reasons.push(`${Math.round(optOutRate * 100)} in every 100 people who got an offer this week replied STOP.`); advice.push("Message fewer people, and only those who asked to hear from you.") }
  else if (optOutRate !== null && optOutRate >= 0.015) { raise("watch"); reasons.push(`${(optOutRate * 100).toFixed(1)} in every 100 people who got an offer this week replied STOP.`) }
  if (failureRate !== null && failureRate >= 0.25) { raise("protect"); reasons.push(`${Math.round(failureRate * 100)} in every 100 messages this week did not go through.`); advice.push("Check that the numbers are right and that your templates are still approved.") }
  else if (failureRate !== null && failureRate >= 0.1) { raise("watch"); reasons.push(`${Math.round(failureRate * 100)} in every 100 messages this week did not go through.`) }

  if (level === "watch" && advice.length === 0) advice.push("Keep offers relevant and spaced out. Send only to people who asked to hear from you.")
  return { level, reasons, advice, optOutRate, failureRate }
}

/** How many offers one person may get in a rolling week, across every journey and campaign. Many offers in a short time is what makes people report a number. */
export const MARKETING_PER_PERSON_PER_WEEK = 3

export function eventKind(event: unknown): HealthInputs["recentEvent"] {
  if (typeof event !== "string") return null
  const value = event.toUpperCase()
  if (value === "FLAGGED") return "FLAGGED"
  if (value === "DOWNGRADE") return "DOWNGRADE"
  return "OTHER"
}

export const HEALTH_LABEL: Record<HealthLevel, string> = { good: "Healthy", watch: "Watch", protect: "Protecting your number" }
