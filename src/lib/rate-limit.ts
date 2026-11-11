/**
 * In-memory sliding-window rate limiter. Correct for a single container;
 * move to Redis only if the app is ever scaled to several instances.
 */

type Bucket = { hits: number[] }

const buckets = new Map<string, Bucket>()

// Periodically drop buckets that have been empty for a while to avoid unbounded growth.
let lastSweep = Date.now()
function sweep(now: number) {
  if (now - lastSweep < 60_000) return
  lastSweep = now
  for (const [key, bucket] of buckets) {
    if (bucket.hits.length === 0 || now - bucket.hits[bucket.hits.length - 1] > 15 * 60_000) {
      buckets.delete(key)
    }
  }
}

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  sweep(now)
  let bucket = buckets.get(key)
  if (!bucket) {
    bucket = { hits: [] }
    buckets.set(key, bucket)
  }
  const windowStart = now - windowMs
  bucket.hits = bucket.hits.filter((t) => t > windowStart)

  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0]
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
    return { allowed: false, remaining: 0, retryAfterSeconds }
  }

  bucket.hits.push(now)
  return { allowed: true, remaining: limit - bucket.hits.length, retryAfterSeconds: 0 }
}

export function resetRateLimit(key: string) {
  buckets.delete(key)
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
