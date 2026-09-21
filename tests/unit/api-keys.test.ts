import { describe, expect, it } from "vitest"
import { createHash } from "node:crypto"
import { generateApiKey } from "@/lib/api-keys"

describe("generateApiKey", () => {
  it("starts with lh_", () => {
    expect(generateApiKey().fullKey).toMatch(/^lh_/)
  })

  it("generates unique keys", () => {
    const a = generateApiKey()
    const b = generateApiKey()
    expect(a.fullKey).not.toBe(b.fullKey)
  })

  it("only the hash verifies the key", () => {
    const { fullKey, keyHash } = generateApiKey()
    expect(createHash("sha256").update(fullKey).digest("hex")).toBe(keyHash)
    expect(createHash("sha256").update("wrong-key").digest("hex")).not.toBe(keyHash)
  })

  it("prefix is the first 10 characters of the full key", () => {
    const { fullKey, prefix } = generateApiKey()
    expect(prefix).toBe(fullKey.slice(0, 10))
  })
})
