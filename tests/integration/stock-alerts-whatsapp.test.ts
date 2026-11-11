import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { encrypt } from "@/lib/crypto"

// Neither Meta nor the mail server can be reached from here: both are replaced.
const wa = vi.hoisted(() => vi.fn())
const mail = vi.hoisted(() => vi.fn())
vi.mock("@/lib/whatsapp/service", () => ({ sendWhatsAppTemplate: wa, sendWhatsAppText: vi.fn(), sendWhatsAppMedia: vi.fn() }))
vi.mock("@/lib/mailer", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/mailer")>()), sendMail: mail }))

import { loadWaiting, maybeCreatePriceDropAlert, maybeCreateRestockAlert, sendStockAlert } from "@/lib/stock-alerts"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
const userIds: string[] = []
let owner = { id: "", email: "" }
let productId = ""
let variantId = ""
const lead: Record<string, string> = {}
let counter = 0

const person = (name: string, extra: { phone?: string; email?: string }) => prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name, ...extra } })
const org = () => ({ id: organizationId, name: "TechNest", timezone: "Asia/Kolkata" })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userIds.push(user.id)
  owner = { id: user.id, email: user.email }
  organizationId = organization.id
  const account = await prisma.whatsAppAccount.create({ data: { organizationId, wabaId: "WABA-A", phoneNumberId: `pn-alerts-${Date.now()}`, displayPhone: "+1 555 000 5555", tokenEncrypted: encrypt("fake-token") } })
  const template = await prisma.whatsAppTemplate.create({
    data: {
      organizationId, accountId: account.id, name: "back_in_stock", language: "en", category: "UTILITY", status: "APPROVED",
      content: { header: null, body: "Hi {{1}}, {{2}} is back in stock. See it: {{3}}", footer: null, buttons: [], variables: [{ index: 1, label: "First name", example: "Asha", source: "FIRST_NAME" }, { index: 2, label: "Product", example: "Laptop", source: "NONE" }, { index: 3, label: "Link", example: "https://x", source: "NONE" }] },
    },
  })
  await prisma.organization.update({ where: { id: organizationId }, data: { stockAlertWhatsApp: { restock: { templateId: template.id, values: { "2": "{product} ({version})", "3": "{link}" } }, priceDrop: { templateId: template.id, values: { "2": "{product} now {price}", "3": "{link}" } } } } })
  const product = await prisma.product.create({ data: { organizationId, name: "Lenovo IdeaPad Slim 3", variants: { create: [{ label: "16 GB", price: 52990, stockOnHand: 3, position: 0 }] } }, include: { variants: true } })
  productId = product.id
  variantId = product.variants[0].id

  lead.agreed = (await person("Asha Kumar", { phone: "+919800000101", email: "asha@example.com" })).id
  lead.noConsent = (await person("Kiran", { phone: "+919800000102", email: "kiran@example.com" })).id
  lead.phoneOnly = (await person("Farhan", { phone: "+919800000103" })).id
  lead.nothing = (await person("Nobody", {})).id
  lead.optedOut = (await person("Neha", { phone: "+919800000104" })).id
  await prisma.whatsAppContact.createMany({ data: [
    { organizationId, phone: "+919800000101", optInAt: new Date(), optInSource: "form" },
    { organizationId, phone: "+919800000103", lastInboundAt: new Date() },
    { organizationId, phone: "+919800000104", optInAt: new Date(), optOutAt: new Date() },
  ] })
  for (const id of Object.values(lead)) await prisma.leadInterest.create({ data: { organizationId, leadId: id, productId, variantIds: [] } })
}, 90_000)

beforeEach(() => {
  wa.mockReset()
  mail.mockReset()
  wa.mockImplementation(async () => ({ ok: true, message: { id: `m${++counter}`, waMessageId: `wamid.${Date.now()}.${counter}` } }))
  mail.mockImplementation(async () => ({ ok: true, messageId: `mail-${++counter}` }))
})

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("who can be told, and how", () => {
  it("offers WhatsApp to people who agreed or wrote first, email to the rest, and says why someone cannot be reached", async () => {
    const waiting = await loadWaiting(organizationId, variantId, "Asia/Kolkata")
    const by = (id: string) => waiting!.people.find((row) => row.leadId === id)!
    expect(by(lead.agreed)).toMatchObject({ state: "ready", whatsapp: true, email: "asha@example.com", phone: "+919800000101" })
    expect(by(lead.noConsent)).toMatchObject({ state: "ready", whatsapp: false, email: "kiran@example.com" })
    expect(by(lead.phoneOnly)).toMatchObject({ state: "ready", whatsapp: true, email: null })
    expect(by(lead.nothing)).toMatchObject({ state: "blocked" })
    expect(by(lead.optedOut)).toMatchObject({ state: "blocked", whatsapp: false })
    expect(by(lead.optedOut).reason).toMatch(/opted out/i)
  }, 90_000)

  it("falls back to email-only when WhatsApp is not set up", async () => {
    const original = (await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } })).stockAlertWhatsApp
    await prisma.organization.update({ where: { id: organizationId }, data: { stockAlertWhatsApp: {} } })
    try {
      const waiting = await loadWaiting(organizationId, variantId, "Asia/Kolkata")
      expect(waiting!.people.every((row) => row.whatsapp === false)).toBe(true)
      expect(waiting!.people.find((row) => row.leadId === lead.phoneOnly)!.state).toBe("blocked")
    } finally {
      await prisma.organization.update({ where: { id: organizationId }, data: { stockAlertWhatsApp: original as Prisma.InputJsonValue } })
    }
  }, 90_000)
})

describe("sending an alert", () => {
  it("messages the person on WhatsApp where possible and by email where not, and records how each was told", async () => {
    const alert = await prisma.stockAlert.create({ data: { organizationId, productId, variantId, stockWhenCreated: 3, createdById: owner.id } })
    const result = await sendStockAlert({ organization: org(), user: owner, alertId: alert.id, leadIds: [lead.agreed, lead.noConsent, lead.phoneOnly], note: null })
    expect(result).toMatchObject({ ok: true, sent: 3, failed: 0 })
    // WhatsApp for the two who can be reached there, with their name, the product and a link made for them.
    expect(wa).toHaveBeenCalledTimes(2)
    const first = wa.mock.calls.map((call) => call[0]).find((call) => call.to === "+919800000101")
    expect(first).toMatchObject({ name: "back_in_stock", language: "en", leadId: lead.agreed, sentById: owner.id })
    const params = first.components[0].parameters.map((p: { text: string }) => p.text)
    expect(params[0]).toBe("Asha")
    expect(params[1]).toBe("Lenovo IdeaPad Slim 3 (16 GB)")
    expect(params[2]).toMatch(/\/p\/[A-Za-z0-9_-]{12}$/)
    expect(await prisma.trackedLink.count({ where: { leadId: lead.agreed, kind: "PRODUCT", productId } })).toBe(1)
    // Email for the one WhatsApp could not reach.
    expect(mail).toHaveBeenCalledTimes(1)
    const rows = await prisma.stockAlertRecipient.findMany({ where: { alertId: alert.id } })
    expect(rows.map((row) => `${row.leadId === lead.agreed ? "agreed" : row.leadId === lead.noConsent ? "noConsent" : "phoneOnly"}:${row.channel}:${row.status}`).sort()).toEqual(["agreed:WHATSAPP:SENT", "noConsent:EMAIL:SENT", "phoneOnly:WHATSAPP:SENT"])
  }, 90_000)

  it("emails the person instead when the number turns out not to be on WhatsApp", async () => {
    wa.mockResolvedValue({ ok: false, code: "NOT_ON_WHATSAPP", message: "This number is not on WhatsApp." })
    // Someone not told about this product in the last week (the repeat rule), who agreed to WhatsApp and also has an email.
    const variant = await prisma.productVariant.create({ data: { productId, label: "8 GB", price: 46990, stockOnHand: 2, position: 1 } })
    const both = await person("Both Ways", { phone: "+919800000106", email: "both@example.com" })
    await prisma.whatsAppContact.create({ data: { organizationId, phone: "+919800000106", optInAt: new Date() } })
    await prisma.leadInterest.create({ data: { organizationId, leadId: both.id, productId, variantIds: [variant.id] } })
    const alert = await prisma.stockAlert.create({ data: { organizationId, productId, variantId: variant.id, stockWhenCreated: 2, createdById: owner.id } })
    const result = await sendStockAlert({ organization: org(), user: owner, alertId: alert.id, leadIds: [both.id], note: null })
    expect(result).toMatchObject({ ok: true, sent: 1, failed: 0 })
    const rows = await prisma.stockAlertRecipient.findMany({ where: { alertId: alert.id }, orderBy: { createdAt: "asc" } })
    expect(rows.map((row) => `${row.channel}:${row.status}`)).toEqual(["WHATSAPP:FAILED", "EMAIL:SENT"])
  }, 90_000)

  it("counts someone as not reached when WhatsApp fails and they have no email", async () => {
    wa.mockResolvedValue({ ok: false, code: "FAILED", message: "Meta did not answer in time." })
    const variant = await prisma.productVariant.create({ data: { productId, label: "32 GB", price: 70990, stockOnHand: 1, position: 2 } })
    const phoneOnly = await person("Phone Only", { phone: "+919800000107" })
    await prisma.whatsAppContact.create({ data: { organizationId, phone: "+919800000107", lastInboundAt: new Date() } })
    await prisma.leadInterest.create({ data: { organizationId, leadId: phoneOnly.id, productId, variantIds: [variant.id] } })
    const alert = await prisma.stockAlert.create({ data: { organizationId, productId, variantId: variant.id, stockWhenCreated: 1, createdById: owner.id } })
    const result = await sendStockAlert({ organization: org(), user: owner, alertId: alert.id, leadIds: [phoneOnly.id], note: null })
    expect(result).toMatchObject({ ok: true, sent: 0, failed: 1 })
    expect(mail).not.toHaveBeenCalled()
  }, 90_000)

  it("tells people automatically when stock is received, over the channel that suits them", async () => {
    const variant = await prisma.productVariant.create({ data: { productId, label: "4 GB", price: 30990, stockOnHand: 4, position: 3 } })
    const waiter = await person("Auto Waiter", { phone: "+919800000105", email: "auto@example.com" })
    await prisma.whatsAppContact.create({ data: { organizationId, phone: "+919800000105", optInAt: new Date() } })
    await prisma.leadInterest.create({ data: { organizationId, leadId: waiter.id, productId, variantIds: [variant.id] } })
    const alert = await maybeCreateRestockAlert({ organizationId, variantId: variant.id, userId: owner.id, timeZone: "Asia/Kolkata", automatic: true })
    expect(alert).not.toBeNull()
    expect(wa).toHaveBeenCalledTimes(1)
    expect(wa.mock.calls[0][0].to).toBe("+919800000105")
    expect(mail).not.toHaveBeenCalled()
    expect((await prisma.stockAlert.findUniqueOrThrow({ where: { id: alert!.id } })).status).toBe("DISMISSED")
  }, 90_000)
})

describe("price-drop alerts", () => {
  async function fresh(label: string) {
    const variant = await prisma.productVariant.create({ data: { productId, label, price: 1000, stockOnHand: 5, position: 10 + ++counter } })
    const asker = await person(`Asker ${label}`, { email: `${label.replace(/\W/g, "")}@example.com` })
    await prisma.leadInterest.create({ data: { organizationId, leadId: asker.id, productId, variantIds: [variant.id] } })
    return { variant, asker }
  }

  it("opens a draft alert for a real drop and tells the owner, but sends nothing by itself", async () => {
    const { variant } = await fresh("drop-a")
    const alert = await maybeCreatePriceDropAlert({ organizationId, variantId: variant.id, oldPrice: 1000, newPrice: 900, userId: owner.id, timeZone: "Asia/Kolkata" })
    expect(alert).toMatchObject({ kind: "PRICE_DROP", status: "OPEN" })
    expect(Number(alert!.oldPrice)).toBe(1000)
    expect(Number(alert!.newPrice)).toBe(900)
    expect(await prisma.notification.count({ where: { recipientId: owner.id, type: "stock_alert", title: { contains: "cheaper" } } })).toBeGreaterThan(0)
    expect(wa).not.toHaveBeenCalled()
    expect(mail).not.toHaveBeenCalled()
  }, 90_000)

  it("ignores a small drop, a rise, and a product nobody asked about", async () => {
    const { variant } = await fresh("drop-b")
    expect(await maybeCreatePriceDropAlert({ organizationId, variantId: variant.id, oldPrice: 1000, newPrice: 985, userId: owner.id, timeZone: "UTC" })).toBeNull()
    expect(await maybeCreatePriceDropAlert({ organizationId, variantId: variant.id, oldPrice: 1000, newPrice: 1200, userId: owner.id, timeZone: "UTC" })).toBeNull()
    const lonely = await prisma.productVariant.create({ data: { productId, label: "nobody", price: 500, stockOnHand: 2, position: 99 } })
    expect(await maybeCreatePriceDropAlert({ organizationId, variantId: lonely.id, oldPrice: 500, newPrice: 400, userId: owner.id, timeZone: "UTC" })).toBeNull()
  }, 90_000)

  it("keeps the first 'before' price when the price drops again before anyone acts, and does not open a second alert", async () => {
    const { variant } = await fresh("drop-c")
    const first = await maybeCreatePriceDropAlert({ organizationId, variantId: variant.id, oldPrice: 1000, newPrice: 900, userId: owner.id, timeZone: "UTC" })
    const second = await maybeCreatePriceDropAlert({ organizationId, variantId: variant.id, oldPrice: 900, newPrice: 800, userId: owner.id, timeZone: "UTC" })
    expect(second!.id).toBe(first!.id)
    expect(Number(second!.oldPrice)).toBe(1000)
    expect(Number(second!.newPrice)).toBe(800)
  }, 90_000)

  it("says it is a price drop in the email, with the old and new price", async () => {
    const { variant, asker } = await fresh("drop-d")
    const alert = await maybeCreatePriceDropAlert({ organizationId, variantId: variant.id, oldPrice: 1000, newPrice: 900, userId: owner.id, timeZone: "UTC" })
    await prisma.productVariant.update({ where: { id: variant.id }, data: { price: 900 } })
    const result = await sendStockAlert({ organization: org(), user: owner, alertId: alert!.id, leadIds: [asker.id], note: null })
    expect(result).toMatchObject({ ok: true, sent: 1 })
    const sent = mail.mock.calls[0][0]
    expect(sent.subject).toMatch(/^Price drop:/)
    expect(sent.text).toContain("₹1,000")
    expect(sent.text).toContain("₹900")
  }, 90_000)
})
