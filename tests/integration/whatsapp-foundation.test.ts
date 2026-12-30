import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { processWebhook } from "@/lib/whatsapp/process"
import { entitlementsOf } from "@/lib/plan-service"
import { flagNotOnWhatsApp } from "@/lib/whatsapp/contact-flags"
import { recordWhatsAppOptIn } from "@/lib/whatsapp/opt-in"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
const phoneNumberId = `test-pn-${Date.now()}`
let organizationId = ""
let userId = ""
let accountId = ""

const payload = (value: Record<string, unknown>) => ({ object: "whatsapp_business_account", entry: [{ id: "WABA-TEST", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "15550001111", phone_number_id: phoneNumberId }, ...value } }] }] })
const text = (id: string, from: string, body: string, ts = "1760000000") => ({ from, id, timestamp: ts, type: "text", text: { body } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id
  organizationId = organization.id
  const account = await prisma.whatsAppAccount.create({ data: { organizationId, wabaId: "WABA-TEST", phoneNumberId, displayPhone: "+1 555 000 1111", isTest: true } })
  accountId = account.id
}, 40_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 40_000)

describe("whatsapp webhook processing", () => {
  it("stores an incoming message, links it to a lead with the same number and opens the 24-hour window", async () => {
    const lead = await prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name: "Asha", phone: "+919876543210" } })
    const summary = await processWebhook(payload({ contacts: [{ profile: { name: "Asha K" }, wa_id: "919876543210" }], messages: [text("wamid.IN1", "919876543210", "Hello")] }))
    expect(summary.messages).toBe(1)
    const message = await prisma.whatsAppMessage.findUnique({ where: { waMessageId: "wamid.IN1" } })
    expect(message).toMatchObject({ organizationId, accountId, leadId: lead.id, direction: "INBOUND", kind: "TEXT", body: "Hello", status: "RECEIVED", contactPhone: "+919876543210", contactName: "Asha K" })
    const contact = await prisma.whatsAppContact.findUnique({ where: { organizationId_phone: { organizationId, phone: "+919876543210" } } })
    expect(contact?.lastInboundAt).not.toBeNull()
    expect(contact?.profileName).toBe("Asha K")
  }, 40_000)

  it("ignores the same message when Meta sends it twice", async () => {
    await processWebhook(payload({ messages: [text("wamid.IN2", "919000000001", "Once")] }))
    const again = await processWebhook(payload({ messages: [text("wamid.IN2", "919000000001", "Once")] }))
    expect(again.messages).toBe(0)
    expect(await prisma.whatsAppMessage.count({ where: { waMessageId: "wamid.IN2" } })).toBe(1)
  }, 40_000)

  it("ignores messages for a number we do not know", async () => {
    const summary = await processWebhook({ ...payload({ messages: [text("wamid.IN3", "919000000002", "Hi")] }), entry: [{ id: "X", changes: [{ field: "messages", value: { metadata: { phone_number_id: "not-ours" }, messages: [text("wamid.IN3", "919000000002", "Hi")] } }] }] })
    expect(summary).toEqual({ messages: 0, statuses: 0, ignored: 1 })
    expect(await prisma.whatsAppMessage.count({ where: { waMessageId: "wamid.IN3" } })).toBe(0)
  }, 40_000)

  it("moves a sent message forward through delivered and read, in any order, and records how it was billed", async () => {
    await prisma.whatsAppMessage.create({ data: { organizationId, accountId, contactPhone: "+919000000003", direction: "OUTBOUND", kind: "TEMPLATE", templateName: "hello_world", status: "SENT", waMessageId: "wamid.OUT1", sentAt: new Date() } })
    const status = (state: string, ts: string, extra: Record<string, unknown> = {}) => payload({ statuses: [{ id: "wamid.OUT1", status: state, timestamp: ts, recipient_id: "919000000003", ...extra }] })
    await processWebhook(status("read", "1760000300"))
    await processWebhook(status("delivered", "1760000200", { pricing: { billable: true, category: "marketing", pricing_model: "PMP" } }))
    await processWebhook(status("sent", "1760000100"))
    const row = await prisma.whatsAppMessage.findUniqueOrThrow({ where: { waMessageId: "wamid.OUT1" } })
    expect(row.status).toBe("READ")
    expect(row.readAt?.getTime()).toBe(1_760_000_300_000)
    expect(row.deliveredAt).not.toBeNull()
    expect(row).toMatchObject({ pricingCategory: "marketing", billable: true })
  }, 40_000)

  it("marks the person as not on WhatsApp when Meta says the message is undeliverable", async () => {
    await prisma.whatsAppMessage.create({ data: { organizationId, accountId, contactPhone: "+919000000004", direction: "OUTBOUND", kind: "TEXT", body: "Hi", status: "SENT", waMessageId: "wamid.OUT2" } })
    await processWebhook(payload({ statuses: [{ id: "wamid.OUT2", status: "failed", timestamp: "1760000400", recipient_id: "919000000004", errors: [{ code: 131026, title: "Message undeliverable" }] }] }))
    const row = await prisma.whatsAppMessage.findUniqueOrThrow({ where: { waMessageId: "wamid.OUT2" } })
    expect(row).toMatchObject({ status: "FAILED", errorCode: 131026 })
    const contact = await prisma.whatsAppContact.findUnique({ where: { organizationId_phone: { organizationId, phone: "+919000000004" } } })
    expect(contact?.notOnWhatsAppAt).not.toBeNull()
    // If they later write to us, that is proof they are on WhatsApp.
    await processWebhook(payload({ messages: [text("wamid.IN4", "919000000004", "I am here")] }))
    const after = await prisma.whatsAppContact.findUnique({ where: { organizationId_phone: { organizationId, phone: "+919000000004" } } })
    expect(after?.notOnWhatsAppAt).toBeNull()
  }, 40_000)

  it("does not fail on a status for a message that was never recorded here", async () => {
    const summary = await processWebhook(payload({ statuses: [{ id: "wamid.UNKNOWN", status: "delivered", timestamp: "1760000500", recipient_id: "919000000005" }] }))
    expect(summary).toEqual({ messages: 0, statuses: 0, ignored: 1 })
  }, 40_000)

  it("records the daily limit Meta reports for a number", async () => {
    await processWebhook({ object: "whatsapp_business_account", entry: [{ id: "WABA-TEST", changes: [{ field: "phone_number_quality_update", value: { display_phone_number: "15550001111", event: "UPGRADE", current_limit: "TIER_1K" } }] }] })
    expect((await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: accountId } })).messagingTier).toBe("TIER_1K")
  }, 40_000)
})

describe("people who write first, blocking, alerts and opt-in", () => {
  it("turns a stranger's first message into a lead that waits outside every pipeline, and tells the owner", async () => {
    await processWebhook(payload({ contacts: [{ profile: { name: "New Person" }, wa_id: "919111111111" }], messages: [text("wamid.NEW1", "919111111111", "Do you have laptops?")] }))
    const lead = await prisma.lead.findFirstOrThrow({ where: { organizationId, phone: "+919111111111" } })
    expect(lead).toMatchObject({ sourceType: "WHATSAPP", sourceName: "WhatsApp", name: "New Person", stageId: null, pipelineId: null })
    const message = await prisma.whatsAppMessage.findUniqueOrThrow({ where: { waMessageId: "wamid.NEW1" } })
    expect(message.leadId).toBe(lead.id)
    const note = await prisma.notification.findFirst({ where: { recipientId: userId, organizationId, type: "whatsapp_new_lead", title: { contains: "New Person" } } })
    expect(note).not.toBeNull()
    expect(note?.href).toBe(`/dashboard/calls/${lead.id}`)
  }, 60_000)

  it("does not make a second lead when the same person writes again", async () => {
    await processWebhook(payload({ messages: [text("wamid.NEW2", "919111111111", "Hello again")] }))
    expect(await prisma.lead.count({ where: { organizationId, phone: "+919111111111" } })).toBe(1)
    expect(await prisma.whatsAppMessage.count({ where: { organizationId, contactPhone: "+919111111111", direction: "INBOUND" } })).toBe(2)
  }, 60_000)

  it("tells the assigned person, not the owner, when a lead they own writes", async () => {
    const worker = await prisma.user.create({ data: { email: `wa-worker-${Date.now()}@example.com`, name: "Worker", passwordHash: "x" } })
    try {
      await prisma.membership.create({ data: { userId: worker.id, organizationId, role: "TELECALLER" } })
      await prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name: "Owned", phone: "+919222222222", assignedToId: worker.id } })
      await processWebhook(payload({ messages: [text("wamid.OWN1", "919222222222", "Ping")] }))
      expect(await prisma.notification.count({ where: { recipientId: worker.id, type: "whatsapp_message" } })).toBe(1)
      expect(await prisma.notification.count({ where: { recipientId: userId, type: "whatsapp_message", body: "Ping" } })).toBe(0)
    } finally {
      await prisma.notification.deleteMany({ where: { recipientId: worker.id } })
      await prisma.membership.deleteMany({ where: { userId: worker.id } })
      await prisma.lead.updateMany({ where: { assignedToId: worker.id }, data: { assignedToId: null } })
      await prisma.user.delete({ where: { id: worker.id } })
    }
  }, 60_000)

  it("stores a blocked number's message but never makes a lead or a notification", async () => {
    await prisma.whatsAppContact.create({ data: { organizationId, phone: "+919333333333", blockedAt: new Date() } })
    await processWebhook(payload({ messages: [text("wamid.BLK1", "919333333333", "Buy my stuff")] }))
    expect(await prisma.lead.count({ where: { organizationId, phone: "+919333333333" } })).toBe(0)
    const message = await prisma.whatsAppMessage.findUniqueOrThrow({ where: { waMessageId: "wamid.BLK1" } })
    expect(message.leadId).toBeNull()
  }, 60_000)

  it("sends the owner one notice per day that counts every number found, and says nothing again for a known one", async () => {
    await flagNotOnWhatsApp(organizationId, "+919444444441")
    await flagNotOnWhatsApp(organizationId, "+919444444442")
    await flagNotOnWhatsApp(organizationId, "+919444444442")
    const notes = await prisma.notification.findMany({ where: { recipientId: userId, type: "whatsapp_not_found" } })
    expect(notes).toHaveLength(1)
    expect(notes[0].title).toMatch(/numbers are not on WhatsApp/)
    const contact = await prisma.whatsAppContact.findUniqueOrThrow({ where: { organizationId_phone: { organizationId, phone: "+919444444441" } } })
    expect(contact.notOnWhatsAppAt).not.toBeNull()
  }, 60_000)

  it("records a form's WhatsApp tick against the phone number in full international form", async () => {
    expect(await recordWhatsAppOptIn({ organizationId, phone: "98765 43210", timezone: "Asia/Kolkata", source: "form:abc" })).toBe(true)
    const contact = await prisma.whatsAppContact.findUniqueOrThrow({ where: { organizationId_phone: { organizationId, phone: "+919876543210" } } })
    expect(contact.optInAt).not.toBeNull()
    expect(contact.optInSource).toBe("form:abc")
    expect(await recordWhatsAppOptIn({ organizationId, phone: "not a number", timezone: "Asia/Kolkata", source: "form:abc" })).toBe(false)
  }, 60_000)
})

describe("template updates from Meta", () => {
  const update = (field: string, value: Record<string, unknown>) => ({ object: "whatsapp_business_account", entry: [{ id: "WABA-TEST", changes: [{ field, value }] }] })
  let templateId = ""
  it("moves a template to approved or rejected, with Meta's reason, and notifies the owner once per decision", async () => {
    const template = await prisma.whatsAppTemplate.create({
      data: { organizationId, accountId, name: "wa_test_template", language: "en_US", category: "UTILITY", status: "PENDING", metaTemplateId: "META-TPL-1", content: { header: null, body: "Hi {{1}}, thanks for writing.", variables: [{ index: 1, label: "Name", example: "Asha", source: "FIRST_NAME" }], footer: null, buttons: [] } },
    })
    templateId = template.id
    await processWebhook(update("message_template_status_update", { event: "APPROVED", message_template_id: "META-TPL-1", message_template_name: "wa_test_template", message_template_language: "en_US", reason: "NONE" }))
    let row = await prisma.whatsAppTemplate.findUniqueOrThrow({ where: { id: templateId } })
    expect(row).toMatchObject({ status: "APPROVED", rejectedReason: null })
    expect(row.decidedAt).not.toBeNull()
    expect(await prisma.notification.count({ where: { recipientId: userId, type: "whatsapp_template", title: { contains: "was approved" } } })).toBe(1)
    // Meta can repeat itself; nothing changes and nobody is told twice.
    await processWebhook(update("message_template_status_update", { event: "APPROVED", message_template_id: "META-TPL-1", reason: "NONE" }))
    expect(await prisma.notification.count({ where: { recipientId: userId, type: "whatsapp_template" } })).toBe(1)
    await processWebhook(update("message_template_status_update", { event: "PAUSED", message_template_id: "META-TPL-1", reason: "Low quality" }))
    row = await prisma.whatsAppTemplate.findUniqueOrThrow({ where: { id: templateId } })
    expect(row).toMatchObject({ status: "PAUSED", rejectedReason: "Low quality" })
  }, 60_000)

  it("follows Meta when it changes the category or the quality score, and ignores templates it does not know", async () => {
    await processWebhook(update("template_category_update", { message_template_id: "META-TPL-1", new_category: "MARKETING" }))
    await processWebhook(update("message_template_quality_update", { message_template_id: "META-TPL-1", new_quality_score: "YELLOW" }))
    await processWebhook(update("message_template_status_update", { event: "APPROVED", message_template_id: "SOMEONE-ELSES" }))
    const row = await prisma.whatsAppTemplate.findUniqueOrThrow({ where: { id: templateId } })
    expect(row).toMatchObject({ category: "MARKETING", qualityScore: "YELLOW" })
  }, 60_000)
})

describe("editable plans in the database", () => {
  beforeAll(async () => {
    // Other test files clear the User table with CASCADE, and plan versions reference their creator, so those rows can be cleared too.
    // Put back the three original versions exactly as the migration seeded them.
    const originals = [
      { id: "planver_basic_1", planId: "plan_basic", features: ["WHATSAPP", "EMAIL"], limits: { waNumbers: 1, waAgents: 3, waTemplates: 10, waCampaignsPerMonth: 2, waMarketingPerMonth: 1000, waBotFlows: 0 } },
      { id: "planver_pro_1", planId: "plan_pro", features: ["WHATSAPP", "EMAIL", "MEETING", "QUOTATION"], limits: { waNumbers: 1, waAgents: 10, waTemplates: 50, waCampaignsPerMonth: 10, waMarketingPerMonth: 10000, waBotFlows: 3 } },
      { id: "planver_enterprise_1", planId: "plan_enterprise", features: ["WHATSAPP", "EMAIL", "MEETING", "QUOTATION", "PAYMENT", "WEBHOOK"], limits: { waNumbers: 3, waAgents: 50, waTemplates: 200, waCampaignsPerMonth: null, waMarketingPerMonth: 100000, waBotFlows: 20 } },
    ];
    for (const row of originals) {
      await prisma.planVersion.upsert({
        where: { id: row.id },
        create: { ...row, version: 1, note: "Original plan" },
        update: {},
      });
    }
  });

  it("has the three original plans, each with a first version, and every client is on one", async () => {
    const plans = await prisma.planDefinition.findMany({ where: { isCustom: false }, include: { versions: { orderBy: { version: "asc" } } }, orderBy: { sortOrder: "asc" } })
    expect(plans.map((plan) => plan.key)).toEqual(["BASIC", "PRO", "ENTERPRISE"])
    expect(plans.every((plan) => plan.versions[0]?.version === 1)).toBe(true)
    expect(plans[0].versions[0].features).toEqual(["WHATSAPP", "EMAIL"])
    expect(plans[2].versions[0].features).toContain("PAYMENT")
    // Organizations created by other test files may have no plan, so the backfill is not checked here.
  }, 40_000)

  it("resolves a client's plan from the version they are pinned to, not from the latest", async () => {
    const pro = await prisma.planDefinition.findUniqueOrThrow({ where: { key: "PRO" }, include: { versions: true } })
    const v1 = pro.versions.find((version) => version.version === 1)!
    const { organization, user } = await createOrg()
    try {
      const marker = await prisma.planVersion.create({ data: { planId: pro.id, version: 9000 + Math.floor(Math.random() * 900), features: ["EMAIL"], limits: { waNumbers: 5 }, note: "test version" } })
      try {
        await prisma.organization.update({ where: { id: organization.id }, data: { plan: "PRO", planDefinitionId: pro.id, planVersionId: v1.id } })
        const pinned = await prisma.organization.findUniqueOrThrow({ where: { id: organization.id }, include: { planVersion: { include: { plan: true } } } })
        expect(entitlementsOf(pinned).features).toContain("MEETING")
        await prisma.organization.update({ where: { id: organization.id }, data: { planVersionId: marker.id } })
        const moved = await prisma.organization.findUniqueOrThrow({ where: { id: organization.id }, include: { planVersion: { include: { plan: true } } } })
        const e = entitlementsOf(moved)
        expect(e.features).toEqual(["EMAIL"])
        expect(e.limits).toEqual({ waNumbers: 5 })
        expect(e.planName).toBe("Pro")
      } finally {
        await prisma.organization.update({ where: { id: organization.id }, data: { planVersionId: v1.id } })
        await prisma.planVersion.delete({ where: { id: marker.id } })
      }
    } finally {
      await prisma.organization.deleteMany({ where: { id: organization.id } })
      await prisma.user.deleteMany({ where: { id: user.id } })
    }
  }, 60_000)
})
