import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { prisma } from "@/lib/db"
import { encrypt } from "@/lib/crypto"

// The WhatsApp service and Meta's API are replaced, so nothing here can reach Meta.
const sendText = vi.hoisted(() => vi.fn(async () => ({ ok: true })))
vi.mock("@/lib/whatsapp/service", () => ({ sendWhatsAppText: sendText, sendWhatsAppTemplate: vi.fn(), sendWhatsAppMedia: vi.fn() }))
vi.mock("@/lib/whatsapp/client", async (original) => ({ ...(await original<typeof import("@/lib/whatsapp/client")>()), getPhoneNumber: vi.fn(async () => ({ ok: true, data: { quality_rating: "RED", messaging_limit_tier: "TIER_1K" } })) }))

import { processWebhook } from "@/lib/whatsapp/process"
import { loadNumberHealth, marketingPaused, forgetHealth, recentMarketingFor, marketingCapReached } from "@/lib/whatsapp/health-service"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
let userId = ""
let accountId = ""
const phoneNumberId = `test-pn-health-${Date.now()}`
let counter = 0
const wa = (n: number) => `9198000${String(30000 + n)}`

const inbound = (from: string, body: string, name = "Customer") => processWebhook({ object: "whatsapp_business_account", entry: [{ id: "WABA-H", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "15550008888", phone_number_id: phoneNumberId }, contacts: [{ profile: { name }, wa_id: from }], messages: [{ from, id: `wamid.H.${Date.now()}.${++counter}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body } }] } }] }] })
const contactOf = (from: string) => prisma.whatsAppContact.findUnique({ where: { organizationId_phone: { organizationId, phone: `+${from}` } } })
const leadOf = (from: string) => prisma.lead.findFirstOrThrow({ where: { organizationId, phone: { contains: from.slice(2) } } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: false } })
  accountId = (await prisma.whatsAppAccount.create({ data: { organizationId, wabaId: "WABA-H", phoneNumberId, displayPhone: "+1 555 000 8888", isTest: true, tokenEncrypted: encrypt("test-token"), qualityRating: "GREEN" } })).id
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 60_000)

describe("a customer replies STOP", () => {
  it("stops offers, confirms once, tells the owner, and starts no reply clock", async () => {
    const from = wa(1)
    await inbound(from, "Hello, price of the laptop?")
    const before = await leadOf(from)
    await prisma.lead.update({ where: { id: before.id }, data: { assignedToId: userId, awaitingReplySince: null } })
    sendText.mockClear()
    await inbound(from, "STOP")
    const contact = await contactOf(from)
    expect(contact?.optOutAt).not.toBeNull()
    expect(contact?.optOutSource).toBe("reply")
    expect(sendText).toHaveBeenCalledTimes(1)
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: before.id } })
    expect(lead.awaitingReplySince).toBeNull()
    expect(await prisma.leadEvent.count({ where: { leadId: before.id, type: "OPTED_OUT" } })).toBe(1)
    expect(await prisma.notification.count({ where: { recipientId: userId, type: "WHATSAPP_OPT_OUT" } })).toBe(1)
    await inbound(from, "stop")
    expect(sendText).toHaveBeenCalledTimes(1)
    expect(await prisma.leadEvent.count({ where: { leadId: before.id, type: "OPTED_OUT" } })).toBe(1)
  }, 90_000)

  it("does not mistake an ordinary sentence for a stop", async () => {
    const from = wa(2)
    await inbound(from, "Please don't stop the delivery")
    expect((await contactOf(from))?.optOutAt).toBeNull()
    expect((await leadOf(from)).awaitingReplySince).not.toBeNull()
  }, 90_000)

  it("allows messages again when they reply START", async () => {
    const from = wa(3)
    await inbound(from, "Hi")
    await inbound(from, "unsubscribe")
    expect((await contactOf(from))?.optOutAt).not.toBeNull()
    await inbound(from, "START")
    const contact = await contactOf(from)
    expect(contact?.optOutAt).toBeNull()
    expect(contact?.optInAt).not.toBeNull()
    expect(await prisma.leadEvent.count({ where: { leadId: (await leadOf(from)).id, type: "OPTED_IN" } })).toBe(1)
  }, 90_000)

  it("treats START from someone who never stopped as a normal message", async () => {
    const from = wa(4)
    await inbound(from, "start")
    expect((await leadOf(from)).awaitingReplySince).not.toBeNull()
  }, 90_000)
})

describe("number health", () => {
  it("records Meta's flag, refreshes the rating, warns the managers once and pauses offers", async () => {
    forgetHealth(organizationId)
    expect(await marketingPaused(organizationId)).toBe(false)
    await processWebhook({ object: "whatsapp_business_account", entry: [{ id: "WABA-H", changes: [{ field: "phone_number_quality_update", value: { display_phone_number: "15550008888", event: "FLAGGED", current_limit: "TIER_1K" } }] }] })
    const account = await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: accountId } })
    expect(account.healthEvent).toBe("FLAGGED")
    expect(account.qualityRating).toBe("RED")
    expect(account.messagingTier).toBe("TIER_1K")
    expect(await prisma.notification.count({ where: { recipientId: userId, type: "WHATSAPP_NUMBER_HEALTH" } })).toBe(1)
    const health = await loadNumberHealth(organizationId)
    expect(health?.level).toBe("protect")
    forgetHealth(organizationId)
    expect(await marketingPaused(organizationId)).toBe(true)
  }, 90_000)

  it("counts the offers one person got this week and caps them", async () => {
    const phone = "+919800099977"
    expect(await recentMarketingFor(organizationId, phone)).toBe(0)
    const template = await prisma.whatsAppTemplate.create({ data: { organizationId, accountId, name: "offer_cap", language: "en", category: "MARKETING", status: "APPROVED", content: { header: null, body: "Offer", footer: null, buttons: [], variables: [] } } })
    for (let i = 0; i < 3; i++) await prisma.whatsAppMessage.create({ data: { organizationId, accountId, contactPhone: phone, direction: "OUTBOUND", kind: "TEMPLATE", templateName: template.name, templateLanguage: template.language, status: "SENT" } })
    await prisma.whatsAppMessage.create({ data: { organizationId, accountId, contactPhone: phone, direction: "OUTBOUND", kind: "TEMPLATE", templateName: template.name, templateLanguage: template.language, status: "FAILED" } })
    const count = await recentMarketingFor(organizationId, phone)
    expect(count).toBe(3)
    expect(marketingCapReached(count)).toBe(true)
    expect(marketingCapReached(2)).toBe(false)
  }, 90_000)
})
