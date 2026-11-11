import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { prisma } from "@/lib/db"
import { encrypt } from "@/lib/crypto"

// Meta is replaced, so nothing here can reach it.
const meta = vi.hoisted(() => ({ details: vi.fn(), waba: vi.fn(), apps: vi.fn() }))
vi.mock("@/lib/whatsapp/client", async (original) => ({ ...(await original<typeof import("@/lib/whatsapp/client")>()), getPhoneDetails: meta.details, getWabaDetails: meta.waba, listSubscribedApps: meta.apps }))

import { readinessOf, refreshReadiness, refreshStaleNumbers } from "@/lib/whatsapp/readiness-service"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
let userId = ""
const token = "EAAG" + "r".repeat(80)
let counter = 0
const account = (extra: Record<string, unknown> = {}) => prisma.whatsAppAccount.create({ data: { organizationId, wabaId: `WABA-R${++counter}`, phoneNumberId: `${Date.now()}${counter}`.padEnd(15, "3"), displayPhone: "+91 98765 43210", tokenEncrypted: encrypt(token), ...extra } })
const good = { id: "1", display_phone_number: "+91 98765 43210", verified_name: "AikyaCart", quality_rating: "GREEN", messaging_limit_tier: "TIER_250", code_verification_status: "VERIFIED", status: "CONNECTED", name_status: "APPROVED" }

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id; organizationId = organization.id
}, 90_000)
beforeEach(() => vi.resetAllMocks())
afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 60_000)

describe("checking a number with Meta", () => {
  it("saves what Meta says, including the real daily limit", async () => {
    const row = await account()
    meta.details.mockResolvedValue({ ok: true, data: good })
    meta.waba.mockResolvedValue({ ok: true, data: { account_review_status: "APPROVED", business_verification_status: "not_verified" } })
    meta.apps.mockResolvedValue({ ok: true, data: { data: [{ whatsapp_business_api_data: { id: "9" } }] } })
    expect(await refreshReadiness(row.id)).toEqual({ ok: true })
    const saved = await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: row.id } })
    expect(saved).toMatchObject({ phoneStatus: "CONNECTED", nameStatus: "APPROVED", codeVerification: "VERIFIED", accountReview: "APPROVED", businessVerification: "not_verified", subscribed: true, checkOk: true, messagingTier: "TIER_250", qualityRating: "GREEN" })
    expect(saved.checkedAt).not.toBeNull()
    const readiness = readinessOf(saved)
    expect(readiness.ready).toBe(true)
    expect(readiness.dailyLimit).toBe(250)
    expect(readiness.checks.find((check) => check.key === "business")?.state).toBe("warn")
  }, 90_000)

  it("marks the connection broken when Meta rejects the token, and keeps what it knew", async () => {
    const row = await account({ nameStatus: "APPROVED", messagingTier: "TIER_1K" })
    meta.details.mockResolvedValue({ ok: false, status: 401, code: 190, info: { kind: "auth", message: "expired", retryable: false }, raw: null })
    meta.waba.mockResolvedValue({ ok: false, status: 401, code: 190, info: { kind: "auth", message: "expired", retryable: false }, raw: null })
    meta.apps.mockResolvedValue({ ok: false, status: 401, code: 190, info: { kind: "auth", message: "expired", retryable: false }, raw: null })
    expect((await refreshReadiness(row.id)).ok).toBe(false)
    const saved = await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: row.id } })
    expect(saved).toMatchObject({ checkOk: false, status: "ERROR", nameStatus: "APPROVED", messagingTier: "TIER_1K" })
    expect(readinessOf(saved).ready).toBe(false)
  }, 90_000)

  it("keeps the answers it did get when one of Meta's three questions fails", async () => {
    const row = await account()
    meta.details.mockResolvedValue({ ok: true, data: { ...good, name_status: "PENDING_REVIEW" } })
    meta.waba.mockResolvedValue({ ok: false, status: 500, code: null, info: { kind: "other", message: "later", retryable: true }, raw: null })
    meta.apps.mockResolvedValue({ ok: true, data: { data: [] } })
    expect((await refreshReadiness(row.id)).ok).toBe(true)
    const saved = await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: row.id } })
    expect(saved).toMatchObject({ nameStatus: "PENDING_REVIEW", accountReview: null, subscribed: false })
    expect(readinessOf(saved).checks.find((check) => check.key === "webhook")?.state).toBe("warn")
  }, 90_000)

  it("only rechecks numbers that are overdue, and never the test number", async () => {
    await prisma.whatsAppAccount.deleteMany({ where: { organizationId } })
    const fresh = await account({ checkedAt: new Date(), checkOk: true })
    const stale = await account({ checkedAt: new Date(Date.now() - 7 * 3_600_000), checkOk: true })
    const never = await account()
    const test = await account({ isTest: true })
    meta.details.mockResolvedValue({ ok: true, data: good })
    meta.waba.mockResolvedValue({ ok: true, data: {} })
    meta.apps.mockResolvedValue({ ok: true, data: { data: [] } })
    const count = await refreshStaleNumbers()
    expect(count).toBeGreaterThanOrEqual(2)
    const checked = async (id: string) => (await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id } })).checkedAt!
    expect(Date.now() - (await checked(stale.id)).getTime()).toBeLessThan(60_000)
    expect(Date.now() - (await checked(never.id)).getTime()).toBeLessThan(60_000)
    expect((await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: test.id } })).checkedAt).toBeNull()
    expect(Math.abs((await checked(fresh.id)).getTime() - Date.now())).toBeLessThan(60_000)
  }, 90_000)
})
