import "server-only"
import { timingSafeEqual } from "node:crypto"
import { hmacSha256Hex } from "@/lib/crypto"

/**
 * A booking link a team member sends to one of their leads carries a signed
 * lead id. Whoever opens it books as that lead, even if they type a different
 * email address, so the meeting lands on the right lead and no new lead is made.
 */
function secret() {
  const key = process.env.ENCRYPTION_KEY
  if (!key) throw new Error("ENCRYPTION_KEY is not configured")
  return key
}

export function signLeadMeetingToken(leadId: string) {
  return `${leadId}.${hmacSha256Hex(`meeting-lead:${leadId}`, secret()).slice(0, 32)}`
}

/** Returns the lead id when the token is genuine, otherwise null. */
export function verifyLeadMeetingToken(token: string | null | undefined) {
  if (!token || token.length > 120) return null
  const dot = token.lastIndexOf(".")
  if (dot < 1) return null
  const leadId = token.slice(0, dot)
  const given = Buffer.from(token.slice(dot + 1))
  const expected = Buffer.from(hmacSha256Hex(`meeting-lead:${leadId}`, secret()).slice(0, 32))
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  return leadId
}

export function leadBookingUrl(origin: string, organizationId: string, slug: string, leadId: string) {
  return `${origin.replace(/\/$/, "")}/book/${organizationId}/${slug}?l=${encodeURIComponent(signLeadMeetingToken(leadId))}`
}
