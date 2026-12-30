import "server-only"
import { prisma } from "@/lib/db"

/**
 * Fixed-window rate limiter kept in Postgres. Every server instance shares the same counters, so a limit holds
 * across several servers and survives a deploy. Each check is one atomic statement, so two requests at once
 * cannot both slip under the limit.
 */

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

/** Counters older than this are no longer needed and are removed now and then. */
const KEEP_MS = 24 * 60 * 60_000

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const now = new Date()
  const windowStartIfNew = new Date(now.getTime())
  try {
    // A key whose window has ended starts a new window at 1. Otherwise its count goes up by 1.
    const rows = await prisma.$queryRaw<{ count: number; windowStart: Date }[]>`
      INSERT INTO "RateLimitCounter" ("key", "windowStart", "count")
      VALUES (${key}, ${windowStartIfNew}, 1)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimitCounter"."windowStart" <= ${new Date(now.getTime() - windowMs)} THEN 1 ELSE "RateLimitCounter"."count" + 1 END,
        "windowStart" = CASE WHEN "RateLimitCounter"."windowStart" <= ${new Date(now.getTime() - windowMs)} THEN ${windowStartIfNew} ELSE "RateLimitCounter"."windowStart" END
      RETURNING "count", "windowStart"`
    const row = rows[0]
    if (Math.random() < 0.01) {
      void prisma.rateLimitCounter.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - KEEP_MS) } } }).catch(() => undefined)
    }
    const count = Number(row.count)
    if (count > limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((new Date(row.windowStart).getTime() + windowMs - now.getTime()) / 1000))
      return { allowed: false, remaining: 0, retryAfterSeconds }
    }
    return { allowed: true, remaining: limit - count, retryAfterSeconds: 0 }
  } catch (error) {
    // If the counters cannot be read, the request is allowed and the failure is logged. A database outage affects the whole app anyway.
    console.error(JSON.stringify({ event: "rate_limit_unavailable", error: error instanceof Error ? error.message : "unknown" }))
    return { allowed: true, remaining: limit, retryAfterSeconds: 0 }
  }
}

export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for")
  if (forwardedFor) return forwardedFor.split(",")[0].trim()
  return "unknown"
}

export const RATE_LIMITS = {
  login: { limit: 10, windowMs: 15 * 60_000 },
  callbackRequest: { limit: 5, windowMs: 60 * 60_000 },
  webhook: { limit: 120, windowMs: 60_000 },
  api: { limit: 300, windowMs: 60_000 },
  meta: { limit: 600, windowMs: 60_000 },
} as const
