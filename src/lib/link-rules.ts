import { randomBytes } from "node:crypto"

/** Rules for tracked links with no database in them. */

export function newLinkToken(): string {
  return randomBytes(9).toString("base64url") // 12 characters, 72 bits: cannot be guessed
}

/**
 * Chat apps and search engines open a link the moment it is sent, to build a preview. That is not the customer
 * reading it, so it must not count as "opened" or the telecaller would be told the customer is interested when they have not even seen the message.
 */
const BOT_PATTERN = /(whatsapp|facebookexternalhit|facebot|meta-externalagent|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|googlebot|google-inspectiontool|bingbot|bingpreview|applebot|duckduckbot|baiduspider|yandex|petalbot|semrush|ahrefs|mj12bot|headlesschrome|curl\/|wget\/|python-requests|go-http-client|okhttp|java\/|libwww|bot\b|crawler|spider|preview)/i

export function isLikelyBot(userAgent: string | null | undefined): boolean {
  if (!userAgent || userAgent.trim().length < 8) return true
  return BOT_PATTERN.test(userAgent)
}

/** "first", "2nd", "3rd" ... for the timeline line "Opened the link (2nd time)". */
export function timesPhrase(count: number): string {
  if (count <= 1) return "for the first time"
  const suffix = count % 100 >= 11 && count % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[count % 10] ?? "th"
  return `again (${count}${suffix} time)`
}

/** Two opens within this many seconds are one: someone refreshing the page. */
export const REFRESH_WINDOW_MS = 30_000

/** True when a link may still be opened: it has not been turned off and has not passed its expiry. */
export function linkIsOpen(link: { revokedAt: Date | null; expiresAt: Date | null }, now = new Date()): boolean {
  if (link.revokedAt) return false
  if (link.expiresAt && link.expiresAt <= now) return false
  return true
}
