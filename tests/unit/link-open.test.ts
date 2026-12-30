import { describe, expect, it } from "vitest"
import { linkIsOpen } from "@/lib/link-rules"

describe("linkIsOpen", () => {
  const now = new Date("2026-12-30T10:00:00Z")
  it("is open when it is not revoked and has no expiry", () => {
    expect(linkIsOpen({ revokedAt: null, expiresAt: null }, now)).toBe(true)
  })
  it("is closed once it is revoked", () => {
    expect(linkIsOpen({ revokedAt: new Date("2026-12-29T00:00:00Z"), expiresAt: null }, now)).toBe(false)
  })
  it("is closed after its expiry, and open before it", () => {
    expect(linkIsOpen({ revokedAt: null, expiresAt: new Date("2026-12-30T09:00:00Z") }, now)).toBe(false)
    expect(linkIsOpen({ revokedAt: null, expiresAt: new Date("2026-12-31T09:00:00Z") }, now)).toBe(true)
  })
})
