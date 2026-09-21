import { describe, expect, it } from "vitest"
import { hashPassword, verifyPassword } from "@/lib/password"

describe("password hashing", () => {
  it("verifies the correct password", async () => {
    const hash = await hashPassword("correct horse battery staple")
    expect(await verifyPassword("correct horse battery staple", hash)).toBe(true)
  })

  it("rejects the wrong password", async () => {
    const hash = await hashPassword("correct horse battery staple")
    expect(await verifyPassword("wrong password", hash)).toBe(false)
  })

  it("stores the scrypt parameters in the hash", async () => {
    const hash = await hashPassword("some-password-123")
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$/)
  })

  it("produces a different hash for the same password each time (random salt)", async () => {
    const a = await hashPassword("same-password-1234")
    const b = await hashPassword("same-password-1234")
    expect(a).not.toBe(b)
  })
})
