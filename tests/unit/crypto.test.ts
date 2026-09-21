import { describe, expect, it, vi } from "vitest"

describe("encrypt/decrypt", () => {
  it("round-trips", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto")
    const plaintext = "super-secret-page-token"
    const ciphertext = encrypt(plaintext)
    expect(decrypt(ciphertext)).toBe(plaintext)
  })

  it("produces different ciphertext for the same plaintext (random IV)", async () => {
    const { encrypt } = await import("@/lib/crypto")
    const a = encrypt("hello")
    const b = encrypt("hello")
    expect(a).not.toBe(b)
  })

  it("throws on a tampered ciphertext", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto")
    const ciphertext = encrypt("hello")
    const parts = ciphertext.split(":")
    const tamperedTag = Buffer.from(parts[2], "base64")
    tamperedTag[0] ^= 0xff
    const tampered = [parts[0], parts[1], tamperedTag.toString("base64"), parts[3]].join(":")
    expect(() => decrypt(tampered)).toThrow()
  })

  it("throws when decrypting with a different key", async () => {
    const { encrypt } = await import("@/lib/crypto")
    const ciphertext = encrypt("hello")

    vi.resetModules()
    process.env.ENCRYPTION_KEY = "ZmVkY2JhOTg3NjU0MzIxMGZlZGNiYTk4NzY1NDMyMTA="
    const { decrypt: decryptWithNewKey } = await import("@/lib/crypto")
    expect(() => decryptWithNewKey(ciphertext)).toThrow()

    vi.resetModules()
    process.env.ENCRYPTION_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
  })
})
