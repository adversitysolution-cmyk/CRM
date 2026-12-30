import { describe, expect, it, beforeEach } from "vitest"
import { prisma } from "@/lib/db"
import { rateLimit } from "@/lib/rate-limit"

describe("rateLimit (Postgres counters)", () => {
  beforeEach(async () => {
    await prisma.rateLimitCounter.deleteMany({})
  })

  it("allows up to the limit, then blocks the next request", async () => {
    const key = `test-${Math.random()}`
    for (let i = 0; i < 5; i++) {
      expect((await rateLimit(key, 5, 60_000)).allowed).toBe(true)
    }
    const blocked = await rateLimit(key, 5, 60_000)
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0)
  })

  it("counts every request from concurrent callers exactly once", async () => {
    const key = `burst-${Math.random()}`
    const results = await Promise.all(Array.from({ length: 20 }, () => rateLimit(key, 10, 60_000)))
    expect(results.filter((r) => r.allowed)).toHaveLength(10)
  })

  it("starts a new window after the old one has ended", async () => {
    const key = `window-${Math.random()}`
    await rateLimit(key, 1, 500)
    expect((await rateLimit(key, 1, 500)).allowed).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect((await rateLimit(key, 1, 500)).allowed).toBe(true)
  })
})
