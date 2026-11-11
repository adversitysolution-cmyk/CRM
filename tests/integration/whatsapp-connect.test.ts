import { createHmac } from "node:crypto"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { prisma } from "@/lib/db"
import { decrypt } from "@/lib/crypto"

// Meta is replaced, so nothing here can reach it.
const meta = vi.hoisted(() => ({ phone: vi.fn(), owned: vi.fn(), subscribe: vi.fn(), inspect: vi.fn(), details: vi.fn(), waba: vi.fn(), apps: vi.fn() }))
vi.mock("@/lib/whatsapp/client", async (original) => ({ ...(await original<typeof import("@/lib/whatsapp/client")>()), getPhoneNumber: meta.phone, listWabaPhoneNumbers: meta.owned, subscribeAppToWaba: meta.subscribe, inspectToken: meta.inspect, getPhoneDetails: meta.details, getWabaDetails: meta.waba, listSubscribedApps: meta.apps }))

import { connectNumber, updateCredentials } from "@/lib/whatsapp/connect-service"
import { entitlementsFromVersion, type Entitlements } from "@/lib/entitlements"
import { POST } from "@/app/api/whatsapp/webhook/route"
import { env } from "@/lib/env"
import { createOrg } from "../helpers"

// Creates its own workspaces and removes them afterwards, so it is safe to run against the shared test database.
const orgIds: string[] = []
const userIds: string[] = []
let organizationId = ""
let otherOrgId = ""
const token = "EAAG" + "t".repeat(80)
const secret = "ab12".repeat(8)
const ids = () => ({ wabaId: String(Date.now()).padEnd(15, "1").slice(0, 15), phoneNumberId: String(Date.now() + Math.floor(Math.random() * 1e6)).padEnd(15, "2").slice(0, 15) })
const entitlements = (limit: number | null, whatsapp = true): Entitlements => entitlementsFromVersion({ id: "p", key: "k", name: "Test" }, { id: "v", version: 1, features: whatsapp ? ["WHATSAPP"] : [], limits: { waNumbers: limit }, priceMonthly: null })

function metaWorks(phoneNumberId: string) {
  meta.phone.mockResolvedValue({ ok: true, data: { id: phoneNumberId, display_phone_number: "+91 98765 43210", verified_name: "AikyaCart", quality_rating: "GREEN", messaging_limit_tier: "TIER_250", code_verification_status: "VERIFIED" } })
  meta.owned.mockResolvedValue({ ok: true, data: { data: [{ id: phoneNumberId }] } })
  meta.subscribe.mockResolvedValue({ ok: true, data: { success: true } })
  meta.inspect.mockResolvedValue({ ok: true, appId: "1", scopes: ["whatsapp_business_messaging", "whatsapp_business_management"], expiresAt: null })
  meta.details.mockResolvedValue({ ok: true, data: { id: phoneNumberId, display_phone_number: "+91 98765 43210", verified_name: "AikyaCart", quality_rating: "GREEN", messaging_limit_tier: "TIER_250", code_verification_status: "VERIFIED", status: "CONNECTED", name_status: "APPROVED" } })
  meta.waba.mockResolvedValue({ ok: true, data: { account_review_status: "APPROVED", business_verification_status: "verified" } })
  meta.apps.mockResolvedValue({ ok: true, data: { data: [{ whatsapp_business_api_data: { id: "1" } }] } })
}

beforeAll(async () => {
  for (let i = 0; i < 2; i++) {
    const { user, organization } = await createOrg()
    userIds.push(user.id); orgIds.push(organization.id)
  }
  organizationId = orgIds[0]; otherOrgId = orgIds[1]
}, 90_000)
beforeEach(() => { vi.resetAllMocks() })
afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: { in: orgIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("connecting a number", () => {
  it("saves a number Meta confirms, with the token and secret stored encrypted", async () => {
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    const result = await connectNumber({ organizationId, entitlements: entitlements(2), fields: { wabaId, phoneNumberId, token: `Bearer ${token}`, appSecret: secret } })
    expect(result.ok).toBe(true)
    const row = await prisma.whatsAppAccount.findUniqueOrThrow({ where: { phoneNumberId } })
    expect(row).toMatchObject({ organizationId, wabaId, isTest: false, status: "CONNECTED", qualityRating: "GREEN", messagingTier: "TIER_250", verifiedName: "AikyaCart" })
    expect(row.tokenEncrypted).not.toContain(token)
    expect(decrypt(row.tokenEncrypted!)).toBe(token)
    expect(decrypt(row.appSecretEncrypted!)).toBe(secret)
    expect(meta.subscribe).toHaveBeenCalledWith(token, wabaId)
  }, 90_000)

  it("refuses an account id that does not own that phone number", async () => {
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    meta.owned.mockResolvedValue({ ok: true, data: { data: [{ id: "999999999999999" }] } })
    const result = await connectNumber({ organizationId, entitlements: entitlements(5), fields: { wabaId, phoneNumberId, token, appSecret: "" } })
    expect(result).toMatchObject({ ok: false, field: "wabaId" })
    expect(await prisma.whatsAppAccount.count({ where: { phoneNumberId } })).toBe(0)
  }, 90_000)

  it("refuses a token Meta rejects, and a wrong app secret", async () => {
    const a = ids()
    meta.phone.mockResolvedValue({ ok: false, status: 401, code: 190, info: { kind: "auth", message: "The connection has expired.", retryable: false }, raw: null })
    expect(await connectNumber({ organizationId, entitlements: entitlements(5), fields: { ...a, token, appSecret: "" } })).toMatchObject({ ok: false, field: "token" })
    const b = ids()
    metaWorks(b.phoneNumberId)
    meta.inspect.mockResolvedValue({ ok: false, reason: "secret_wrong" })
    expect(await connectNumber({ organizationId, entitlements: entitlements(5), fields: { ...b, token, appSecret: secret } })).toMatchObject({ ok: false, field: "appSecret" })
    expect(await prisma.whatsAppAccount.count({ where: { phoneNumberId: { in: [a.phoneNumberId, b.phoneNumberId] } } })).toBe(0)
  }, 90_000)

  it("warns, but still connects, when the token lacks a permission or Meta could not double-check", async () => {
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    meta.inspect.mockResolvedValue({ ok: true, appId: "1", scopes: ["whatsapp_business_messaging"], expiresAt: Math.floor(Date.now() / 1000) + 5 * 86_400 })
    const result = await connectNumber({ organizationId, entitlements: entitlements(9), fields: { wabaId, phoneNumberId, token, appSecret: secret } })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.warnings.join(" ")).toMatch(/whatsapp_business_management/)
    if (result.ok) expect(result.warnings.join(" ")).toMatch(/expires in/)
  }, 90_000)

  it("warns when no app secret is given", async () => {
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    const result = await connectNumber({ organizationId, entitlements: entitlements(9), fields: { wabaId, phoneNumberId, token, appSecret: "" } })
    expect(result.ok && result.warnings.join(" ")).toMatch(/no app secret/i)
  }, 90_000)

  it("never lets two workspaces hold the same number, and says nothing about whose it is", async () => {
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    expect((await connectNumber({ organizationId: otherOrgId, entitlements: entitlements(5), fields: { wabaId, phoneNumberId, token, appSecret: "" } })).ok).toBe(true)
    const again = await connectNumber({ organizationId, entitlements: entitlements(5), fields: { wabaId, phoneNumberId, token, appSecret: "" } })
    expect(again).toMatchObject({ ok: false })
    if (!again.ok) expect(again.message).toBe("That number is already connected to another workspace.")
    const mine = await connectNumber({ organizationId: otherOrgId, entitlements: entitlements(5), fields: { wabaId, phoneNumberId, token, appSecret: "" } })
    expect(mine.ok).toBe(false)
  }, 90_000)

  it("stops at the plan's number limit and when WhatsApp is not in the plan", async () => {
    const used = await prisma.whatsAppAccount.count({ where: { organizationId, status: { not: "DISCONNECTED" } } })
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    const full = await connectNumber({ organizationId, entitlements: entitlements(used), fields: { wabaId, phoneNumberId, token, appSecret: "" } })
    expect(full).toMatchObject({ ok: false })
    if (!full.ok) expect(full.message).toMatch(/plan allows/)
    expect(await connectNumber({ organizationId, entitlements: entitlements(null, false), fields: { wabaId, phoneNumberId, token, appSecret: "" } })).toMatchObject({ ok: false, message: "WhatsApp is not part of your plan." })
  }, 90_000)

  it("reconnects a disconnected number instead of adding a second row", async () => {
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    await connectNumber({ organizationId, entitlements: entitlements(null), fields: { wabaId, phoneNumberId, token, appSecret: "" } })
    await prisma.whatsAppAccount.update({ where: { phoneNumberId }, data: { status: "DISCONNECTED", tokenEncrypted: null } })
    const back = await connectNumber({ organizationId, entitlements: entitlements(null), fields: { wabaId, phoneNumberId, token, appSecret: "" } })
    expect(back).toMatchObject({ ok: true, reconnected: true })
    expect(await prisma.whatsAppAccount.count({ where: { phoneNumberId } })).toBe(1)
    expect((await prisma.whatsAppAccount.findUniqueOrThrow({ where: { phoneNumberId } })).status).toBe("CONNECTED")
  }, 90_000)

  it("replaces a token only after Meta accepts the new one for the same number", async () => {
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    await connectNumber({ organizationId, entitlements: entitlements(null), fields: { wabaId, phoneNumberId, token, appSecret: "" } })
    const account = await prisma.whatsAppAccount.findUniqueOrThrow({ where: { phoneNumberId } })
    const newer = "EAAG" + "n".repeat(80)
    meta.phone.mockResolvedValue({ ok: false, status: 401, code: 190, info: { kind: "auth", message: "expired", retryable: false }, raw: null })
    expect((await updateCredentials({ organizationId, accountId: account.id, fields: { token: newer, appSecret: "" } })).ok).toBe(false)
    expect(decrypt((await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: account.id } })).tokenEncrypted!)).toBe(token)
    metaWorks(phoneNumberId)
    expect((await updateCredentials({ organizationId, accountId: account.id, fields: { token: newer, appSecret: "" } })).ok).toBe(true)
    expect(decrypt((await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: account.id } })).tokenEncrypted!)).toBe(newer)
    expect((await updateCredentials({ organizationId: otherOrgId, accountId: account.id, fields: { token: newer, appSecret: "" } })).ok).toBe(false)
  }, 90_000)
})

describe("webhooks for numbers under a client's own Meta app", () => {
  const body = (phoneNumberId: string) => JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "WABA-N1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "919876543210", phone_number_id: phoneNumberId }, statuses: [] } }] }] })
  const sign = (raw: string, key: string) => `sha256=${createHmac("sha256", key).update(raw).digest("hex")}`
  const post = (raw: string, signature: string | null) => POST(new Request("http://localhost/api/whatsapp/webhook", { method: "POST", headers: { "content-type": "application/json", ...(signature ? { "x-hub-signature-256": signature } : {}) }, body: raw }))

  it("trusts the number's own app secret, LeadHub's own, and nothing else", async () => {
    const { wabaId, phoneNumberId } = ids()
    metaWorks(phoneNumberId)
    await connectNumber({ organizationId, entitlements: entitlements(null), fields: { wabaId, phoneNumberId, token, appSecret: secret } })
    const raw = body(phoneNumberId)
    expect((await post(raw, sign(raw, secret))).status).toBe(200)
    expect((await post(raw, sign(raw, "f".repeat(32)))).status).toBe(401)
    expect((await post(raw, null)).status).toBe(401)
    if (env.WHATSAPP_APP_SECRET) expect((await post(raw, sign(raw, env.WHATSAPP_APP_SECRET))).status).toBe(200)
  }, 90_000)

  it("does not let one number's secret sign for another number", async () => {
    const other = ids()
    metaWorks(other.phoneNumberId)
    await connectNumber({ organizationId: otherOrgId, entitlements: entitlements(null), fields: { wabaId: other.wabaId, phoneNumberId: other.phoneNumberId, token, appSecret: "cd34".repeat(8) } })
    const raw = body(other.phoneNumberId)
    expect((await post(raw, sign(raw, secret))).status).toBe(401)
    expect((await post(raw, sign(raw, "cd34".repeat(8)))).status).toBe(200)
  }, 90_000)
})
