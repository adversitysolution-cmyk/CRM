import { describe, expect, it } from "vitest"
import { checkFields, cleanId, cleanSecret, cleanToken, describeExpiry, missingScopes } from "@/lib/whatsapp/connect-rules"

const token = "EAAG" + "x".repeat(60)

describe("pasted WhatsApp details", () => {
  it("accepts ids with stray spaces and refuses what is not an id", () => {
    expect(cleanId(" 1098 7654 3210 987 ")).toBe("109876543210987")
    expect(cleanId("+91 98765 43210")).toBeNull()
    expect(cleanId("abc")).toBeNull()
    expect(cleanId(123)).toBeNull()
  })
  it("cleans a copied token", () => {
    expect(cleanToken(`Bearer ${token}\n`)).toBe(token)
    expect(cleanToken(`"${token}"`)).toBe(token)
    expect(cleanToken("short")).toBeNull()
    expect(cleanToken(`${token} with spaces inside`)).toBe(token + "withspacesinside")
    expect(cleanToken("<script>alert(1)</script>".repeat(3))).toBeNull()
  })
  it("treats the app secret as optional but strict when given", () => {
    expect(cleanSecret(undefined)).toBeNull()
    expect(cleanSecret("")).toBeNull()
    expect(cleanSecret("A".repeat(32))).toBe("a".repeat(32))
    expect(cleanSecret("not a secret")).toBeUndefined()
  })
  it("reports the first problem in a form, naming the field", () => {
    expect(checkFields({ wabaId: "x", phoneNumberId: "1".repeat(15), token, appSecret: "" })).toMatchObject({ ok: false, problem: { field: "wabaId" } })
    expect(checkFields({ wabaId: "1".repeat(15), phoneNumberId: "919876543210x", token, appSecret: "" })).toMatchObject({ ok: false, problem: { field: "phoneNumberId" } })
    expect(checkFields({ wabaId: "1".repeat(15), phoneNumberId: "2".repeat(15), token: "nope", appSecret: "" })).toMatchObject({ ok: false, problem: { field: "token" } })
    expect(checkFields({ wabaId: "1".repeat(15), phoneNumberId: "2".repeat(15), token, appSecret: "zzz" })).toMatchObject({ ok: false, problem: { field: "appSecret" } })
    const good = checkFields({ wabaId: "1".repeat(15), phoneNumberId: "2".repeat(15), token, appSecret: "" })
    expect(good).toMatchObject({ ok: true, value: { appSecret: null } })
  })
  it("flags missing WhatsApp permissions", () => {
    expect(missingScopes(["whatsapp_business_messaging", "whatsapp_business_management"])).toEqual([])
    expect(missingScopes(["whatsapp_business_messaging"])).toEqual(["whatsapp_business_management"])
    expect(missingScopes([])).toHaveLength(2)
  })
  it("warns about a token that will expire soon, and says nothing about one that never does", () => {
    const now = Date.UTC(2026, 9, 25)
    expect(describeExpiry(0, now)).toBeNull()
    expect(describeExpiry(null, now)).toBeNull()
    expect(describeExpiry((now + 10 * 86_400_000) / 1000, now)).toMatch(/expires in 10 days/)
    expect(describeExpiry((now - 86_400_000) / 1000, now)).toMatch(/already expired/)
    expect(describeExpiry((now + 400 * 86_400_000) / 1000, now)).toBeNull()
  })
})
