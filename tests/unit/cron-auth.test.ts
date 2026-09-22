import { describe, expect, it, afterEach } from "vitest"
import { isAuthorizedCronRequest } from "@/lib/cron-auth"

describe("cron-auth", () => {
  afterEach(() => {
    delete process.env.CRON_SECRET
  })

  it("rejects when CRON_SECRET is not configured", () => {
    delete process.env.CRON_SECRET
    const request = new Request("http://localhost/api/cron/follow-up-reminders", {
      headers: { authorization: "Bearer anything" },
    })
    expect(isAuthorizedCronRequest(request)).toBe(false)
  })

  it("rejects a missing or wrong bearer token", () => {
    process.env.CRON_SECRET = "s3cr3t"
    const noAuth = new Request("http://localhost/api/cron/follow-up-reminders")
    expect(isAuthorizedCronRequest(noAuth)).toBe(false)

    const wrongAuth = new Request("http://localhost/api/cron/follow-up-reminders", {
      headers: { authorization: "Bearer wrong" },
    })
    expect(isAuthorizedCronRequest(wrongAuth)).toBe(false)
  })

  it("accepts the correct bearer token", () => {
    process.env.CRON_SECRET = "s3cr3t"
    const request = new Request("http://localhost/api/cron/follow-up-reminders", {
      headers: { authorization: "Bearer s3cr3t" },
    })
    expect(isAuthorizedCronRequest(request)).toBe(true)
  })
})
