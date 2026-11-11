import { describe, expect, it } from "vitest"
import { validateQrDestination } from "@/lib/qr-destination"

describe("dynamic QR destinations", () => {
  it("accepts public HTTPS maps and website links", () => {
    expect(validateQrDestination("https://maps.google.com/?q=Delhi").ok).toBe(true)
    expect(validateQrDestination("https://example.com/path?x=1").ok).toBe(true)
  })
  it.each([
    "http://example.com", "javascript:alert(1)", "https://localhost/test",
    "https://127.0.0.1/", "https://[::1]/", "https://user:password@example.com/",
    "https://server.local/", "https://localhost./", "https://intranet/", "https://example.com\nHeader: x",
  ])("rejects unsafe destination %s", (value) => {
    expect(validateQrDestination(value).ok).toBe(false)
  })
})
