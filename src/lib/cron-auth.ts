import "server-only"
import { timingSafeEqual } from "node:crypto"

/**
 * Shared guard for /api/cron/* routes. These aren't called by a browser —
 * they're hit by an external scheduler (crontab, Vercel Cron, GitHub
 * Actions, etc.) with `Authorization: Bearer <CRON_SECRET>`. See
 * .env.example for how to wire a scheduler to call them.
 *
 * The comparison runs in constant time, so the secret cannot be found one character at a time by timing responses.
 */
export function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = request.headers.get("authorization") ?? ""
  const expected = Buffer.from(`Bearer ${secret}`)
  const actual = Buffer.from(auth)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
