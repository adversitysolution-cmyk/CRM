import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { processWebhook } from "@/lib/whatsapp/process"
import { assignNumber, claimForNumberOwner, numberFor } from "@/lib/whatsapp/routing-service"
import { hashPassword } from "@/lib/password"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards. Nothing is sent to Meta (the "we are closed" and support-link replies are switched off).
const stamp = Date.now()
let organizationId = ""
let ownerId = ""
let priya = ""
let ravi = ""
let sharedId = ""
let priyaNumber = ""
let raviNumber = ""
const PRIYA_PN = `pn-priya-${stamp}`

const make = async (suffix: string, extra: Record<string, unknown> = {}) =>
  prisma.whatsAppAccount.create({ data: { organizationId, wabaId: `waba-a-${stamp}`, phoneNumberId: `pn-${suffix}-${stamp}`, displayPhone: `+9193333${suffix}`, role: "SUPPORT", ...extra } })
const worker = async (name: string) => {
  const user = await prisma.user.create({ data: { email: `${name}-${stamp}@example.com`, name, passwordHash: await hashPassword("a-very-long-test-password") } })
  await prisma.membership.create({ data: { userId: user.id, organizationId, role: "TELECALLER" } })
  return user.id
}
const hook = (phoneNumberId: string, from: string, id: string) => ({ object: "whatsapp_business_account", entry: [{ id: `waba-a-${stamp}`, changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "919333300000", phone_number_id: phoneNumberId }, contacts: [{ profile: { name: "Customer" }, wa_id: from.replace("+", "") }], messages: [{ from: from.replace("+", ""), id, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Hello" } }] } }] }] })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  ownerId = user.id
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: false, afterHoursReplyEnabled: false } })
  priya = await worker("priya")
  ravi = await worker("ravi")
  sharedId = (await make("11111", { role: "BOTH" })).id
  priyaNumber = (await make("22222", { phoneNumberId: PRIYA_PN, role: "BOTH" })).id
  raviNumber = (await make("33333")).id
}, 120_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: [ownerId, priya, ravi] } } })
}, 60_000)

describe("giving a team member their number", () => {
  it("assigns it, makes it a support number, and records the SIM", async () => {
    expect(await assignNumber(organizationId, priya, { accountId: priyaNumber, callNumber: "+919800011111" })).toEqual({ ok: true })
    const account = await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: priyaNumber } })
    expect(account.assignedToId).toBe(priya)
    expect(account.role).toBe("SUPPORT")
    expect((await prisma.membership.findFirstOrThrow({ where: { userId: priya, organizationId } })).callNumber).toBe("+919800011111")
  }, 90_000)

  it("refuses a number that is already someone else's, and people who are not telecallers", async () => {
    const taken = await assignNumber(organizationId, ravi, { accountId: priyaNumber })
    expect(taken.ok).toBe(false)
    if (!taken.ok) expect(taken.message).toMatch(/already belongs to priya/i)
    expect((await assignNumber(organizationId, ownerId, { accountId: raviNumber })).ok).toBe(false)
    expect((await assignNumber(organizationId, ravi, { accountId: "nope" })).ok).toBe(false)
  }, 90_000)

  it("moves a person to a new number when they are given another, so they never hold two", async () => {
    expect(await assignNumber(organizationId, ravi, { accountId: raviNumber })).toEqual({ ok: true })
    expect(await assignNumber(organizationId, ravi, { accountId: sharedId })).toEqual({ ok: true })
    expect((await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: raviNumber } })).assignedToId).toBeNull()
    expect(await assignNumber(organizationId, ravi, { accountId: raviNumber })).toEqual({ ok: true })
    expect((await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: sharedId } })).assignedToId).toBeNull()
  }, 90_000)
})

describe("chats go out from the owner's number", () => {
  it("picks each person's own number for their leads and the shared one for everyone else", async () => {
    await prisma.whatsAppAccount.update({ where: { id: sharedId }, data: { role: "BOTH" } })
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000001", userId: priya }))?.id).toBe(priyaNumber)
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000001", userId: ravi }))?.id).toBe(raviNumber)
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000001", userId: ownerId }))?.id).toBe(sharedId)
    expect((await numberFor(organizationId, "CAMPAIGN"))?.id).toBe(sharedId)
  }, 90_000)

  it("hands a new person who writes to Priya's number to Priya, and keeps the chat on that number", async () => {
    const summary = await processWebhook(hook(PRIYA_PN, "+919711111111", `wamid.A1.${stamp}`))
    expect(summary.messages).toBe(1)
    const lead = await prisma.lead.findFirstOrThrow({ where: { organizationId, phone: { contains: "9711111111" } } })
    expect(lead.assignedToId).toBe(priya)
    // Even if the lead later belongs to Ravi, the reply leaves from the number the customer wrote to.
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919711111111", userId: ravi }))?.id).toBe(priyaNumber)
  }, 90_000)

  it("does not take a lead that already has an owner", async () => {
    const lead = await prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Website", name: "Owned", phone: "+919722222222", assignedToId: ravi, assignedAt: new Date() } })
    expect(await claimForNumberOwner(organizationId, priyaNumber, lead.id)).toBeNull()
    await processWebhook(hook(PRIYA_PN, "+919722222222", `wamid.A2.${stamp}`))
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).assignedToId).toBe(ravi)
  }, 90_000)

  it("leaves a lead unowned when the number belongs to nobody", async () => {
    const lead = await prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Website", name: "Free" } })
    expect(await claimForNumberOwner(organizationId, sharedId, lead.id)).toBeNull()
  }, 90_000)
})

describe("the spare takes over a person's number", () => {
  it("passes the person to the spare and makes the old number the spare", async () => {
    const { swapWithSpare } = await import("@/lib/whatsapp/routing-service")
    const spare = await make("44444", { role: "BACKUP" })
    expect(await swapWithSpare(organizationId, priyaNumber)).toEqual({ ok: true })
    const [old, now] = await Promise.all([prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: priyaNumber } }), prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: spare.id } })])
    expect(old.role).toBe("BACKUP")
    expect(old.assignedToId).toBeNull()
    expect(now.assignedToId).toBe(priya)
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000009", userId: priya }))?.id).toBe(spare.id)
  }, 90_000)
})
