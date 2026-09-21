import { describe, expect, it, beforeEach, afterEach, vi } from "vitest"
import { rateLimit } from "@/lib/rate-limit"

describe("rateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("allows up to the limit, then blocks the next request", () => {
    const key = `test-${Math.random()}`
    for (let i = 0; i < 5; i++) {
      expect(rateLimit(key, 5, 1000).allowed).toBe(true)
    }
    const blocked = rateLimit(key, 5, 1000)
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0)
  })

  it("recovers after the window elapses", () => {
    const key = `test-${Math.random()}`
    for (let i = 0; i < 3; i++) rateLimit(key, 3, 1000)
    expect(rateLimit(key, 3, 1000).allowed).toBe(false)

    vi.advanceTimersByTime(1001)

    expect(rateLimit(key, 3, 1000).allowed).toBe(true)
  })
})
