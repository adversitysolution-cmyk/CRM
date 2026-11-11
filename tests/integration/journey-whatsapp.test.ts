import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { encrypt } from "@/lib/crypto"

// The WhatsApp service is replaced, so nothing here can reach Meta.
const send = vi.hoisted(() => vi.fn())
vi.mock("@/lib/whatsapp/service", () => ({ sendWhatsAppTemplate: send, sendWhatsAppText: vi.fn(async () => ({ ok: true })), sendWhatsAppMedia: vi.fn() }))

import { runDueEnrollments } from "@/lib/journeys/engine"
import { holdLeadAutomation, resumeLeadAutomation, stopLeadAutomation } from "@/lib/journeys/hold"
import { enrollLeads } from "@/lib/journeys/enroll"
import { markReplied } from "@/lib/lead-reply"
import { processWebhook } from "@/lib/whatsapp/process"
import { DEFAULT_HOURS } from "@/lib/business-hours"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
const userIds: string[] = []
let ownerId = ""
let accountId = ""
let planId = ""
let utilityTemplateId = ""
let marketingTemplateId = ""
const phoneNumberId = `test-pn-journey-${Date.now()}`
let counter = 0

const content = (body: string) => ({ header: null, body, footer: null, buttons: [], variables: [{ index: 1, label: "First name", example: "Asha", source: "FIRST_NAME" }] })

async function newLead(name: string, phone: string | null = `+91980000${1000 + ++counter}`) {
  return prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name, phone, email: null } })
}

async function newJourney(templateId: string | null, settings: Record<string, unknown> = {}) {
  const config = templateId ? { templateId } : {}
  const graph = {
    nodes: [
      { id: "t", type: "trigger.leads", position: { x: 0, y: 0 }, config: {} },
      { id: "w", type: "action.whatsapp", position: { x: 0, y: 0 }, config },
      { id: "wait", type: "rule.wait", position: { x: 0, y: 0 }, config: { amount: 3, unit: "days" } },
      { id: "end", type: "action.end", position: { x: 0, y: 0 }, config: {} },
    ],
    edges: [
      { id: "e1", source: "t", target: "w", sourceHandle: "default" },
      { id: "e2", source: "w", target: "wait", sourceHandle: "default" },
      { id: "e3", source: "wait", target: "end", sourceHandle: "default" },
    ],
  }
  const journey = await prisma.journey.create({ data: { organizationId, name: `J${++counter}`, status: "ACTIVE", draftGraph: graph, settings: settings as Prisma.InputJsonValue } })
  const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph } })
  await prisma.journey.update({ where: { id: journey.id }, data: { activeVersionId: version.id } })
  return { journey, version }
}

async function enrollAt(leadId: string, journeyId: string, versionId: string, nodeId: string, nextRunAt: Date, enrolledAt = new Date(Date.now() - 3_600_000)) {
  return prisma.journeyEnrollment.create({ data: { organizationId, journeyId, versionId, leadId, currentNodeId: nodeId, nextRunAt, enrolledAt } })
}

const runEngine = () => runDueEnrollments(50, { onlyOrganizationId: organizationId })
const reload = (id: string) => prisma.journeyEnrollment.findUniqueOrThrow({ where: { id } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userIds.push(user.id)
  ownerId = user.id
  organizationId = organization.id
  // A plan that includes WhatsApp in journeys.
  const plan = await prisma.planDefinition.create({ data: { key: `custom-j-${Date.now()}`, name: "Journey test plan", baseTier: "PRO", isCustom: true } })
  planId = plan.id
  const version = await prisma.planVersion.create({ data: { planId: plan.id, version: 1, features: ["WHATSAPP", "EMAIL", "WA_JOURNEYS"], limits: { waMarketingPerMonth: 1000 } } })
  await prisma.organization.update({ where: { id: organizationId }, data: { planDefinitionId: plan.id, planVersionId: version.id, name: "TechNest" } })
  const account = await prisma.whatsAppAccount.create({ data: { organizationId, wabaId: "WABA-J", phoneNumberId, displayPhone: "+1 555 000 2222", tokenEncrypted: encrypt("fake-token") } })
  accountId = account.id
  const utility = await prisma.whatsAppTemplate.create({ data: { organizationId, accountId, name: "stock_update", language: "en", category: "UTILITY", status: "APPROVED", content: content("Hi {{1}}, your laptop is ready for pickup.") } })
  const marketing = await prisma.whatsAppTemplate.create({ data: { organizationId, accountId, name: "diwali_offer", language: "en", category: "MARKETING", status: "APPROVED", content: content("Hi {{1}}, our Diwali offer is on.") } })
  utilityTemplateId = utility.id
  marketingTemplateId = marketing.id
}, 60_000)

beforeEach(() => {
  send.mockReset()
  send.mockResolvedValue({ ok: true, message: { id: "msg1", waMessageId: `wamid.${Date.now()}.${Math.random()}` } })
})

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.planDefinition.deleteMany({ where: { id: planId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("sending a WhatsApp template from a journey", () => {
  it("sends the template with the lead's first name, records it, and carries on to the next step", async () => {
    const lead = await newLead("Asha Kumar")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "w", new Date())
    await runEngine()
    expect(send).toHaveBeenCalledTimes(1)
    const call = send.mock.calls[0][0]
    expect(call).toMatchObject({ organizationId, accountId, to: lead.phone, name: "stock_update", language: "en", leadId: lead.id, sentById: null })
    expect(call.components).toEqual([{ type: "body", parameters: [{ type: "text", text: "Asha" }] }])
    const message = await prisma.journeyMessage.findFirstOrThrow({ where: { enrollmentId: enrollment.id } })
    expect(message).toMatchObject({ channel: "WHATSAPP", status: "SENT", toAddress: lead.phone, subject: "stock_update" })
    const after = await reload(enrollment.id)
    expect(after.status).toBe("ACTIVE")
    expect(after.currentNodeId).toBe("end")
    expect(after.nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 2 * 86_400_000) // the 3-day wait
  }, 90_000)

  it("leaves quietly, with a reason, for someone who opted out", async () => {
    const lead = await newLead("Opted Out")
    await prisma.whatsAppContact.create({ data: { organizationId, phone: lead.phone!, optOutAt: new Date() } })
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "w", new Date())
    await runEngine()
    expect(send).not.toHaveBeenCalled()
    expect(await reload(enrollment.id)).toMatchObject({ status: "EXITED", exitReason: "opted_out" })
  }, 90_000)

  it("does not send an offer to someone who has not agreed to offers, but does once they have", async () => {
    const stranger = await newLead("No Consent")
    const agreed = await newLead("Agreed")
    await prisma.whatsAppContact.create({ data: { organizationId, phone: agreed.phone!, optInAt: new Date(), optInSource: "form" } })
    const { journey, version } = await newJourney(marketingTemplateId)
    const first = await enrollAt(stranger.id, journey.id, version.id, "w", new Date())
    const second = await enrollAt(agreed.id, journey.id, version.id, "w", new Date())
    await runEngine()
    expect(await reload(first.id)).toMatchObject({ status: "EXITED", exitReason: "no_permission" })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0].to).toBe(agreed.phone)
    expect((await reload(second.id)).status).toBe("ACTIVE")
  }, 90_000)

  it("leaves when the number turns out not to be on WhatsApp", async () => {
    send.mockResolvedValue({ ok: false, code: "NOT_ON_WHATSAPP", message: "This number is not on WhatsApp." })
    const lead = await newLead("Landline")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "w", new Date())
    await runEngine()
    expect(await reload(enrollment.id)).toMatchObject({ status: "EXITED", exitReason: "no_whatsapp" })
    expect((await prisma.journeyMessage.findFirstOrThrow({ where: { enrollmentId: enrollment.id } })).status).toBe("FAILED")
  }, 90_000)

  it("leaves a lead with no usable phone without trying", async () => {
    const lead = await newLead("No Phone", null)
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "w", new Date())
    await runEngine()
    expect(send).not.toHaveBeenCalled()
    expect(await reload(enrollment.id)).toMatchObject({ status: "EXITED", exitReason: "no_phone" })
  }, 90_000)

  it("waits for opening hours instead of sending at night", async () => {
    // Open for one minute at midnight only, so the team is closed almost all day, and the step waits.
    const almostNever = Object.fromEntries(Object.keys(DEFAULT_HOURS).map((day) => [day, { open: "00:00", close: "00:01" }]))
    await prisma.organization.update({ where: { id: organizationId }, data: { businessHours: almostNever, timezone: "UTC" } })
    try {
      const lead = await newLead("Night Owl")
      const { journey, version } = await newJourney(utilityTemplateId)
      const enrollment = await enrollAt(lead.id, journey.id, version.id, "w", new Date())
      await runEngine()
      expect(send).not.toHaveBeenCalled()
      const after = await reload(enrollment.id)
      expect(after.status).toBe("ACTIVE")
      expect(after.currentNodeId).toBe("w")
      expect(after.nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 60_000)
    } finally {
      await prisma.organization.update({ where: { id: organizationId }, data: { businessHours: Prisma.DbNull } })
    }
  }, 90_000)

  it("fails, so someone looks, when the plan does not include WhatsApp in journeys", async () => {
    const basic = await prisma.planVersion.create({ data: { planId, version: 2, features: ["WHATSAPP", "EMAIL"], limits: {} } })
    const original = (await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } })).planVersionId
    await prisma.organization.update({ where: { id: organizationId }, data: { planVersionId: basic.id } })
    try {
      const lead = await newLead("Plan Test")
      const { journey, version } = await newJourney(utilityTemplateId)
      const enrollment = await enrollAt(lead.id, journey.id, version.id, "w", new Date())
      await runEngine()
      expect(send).not.toHaveBeenCalled()
      const after = await reload(enrollment.id)
      expect(after.status).toBe("FAILED")
      expect(after.lastError).toMatch(/plan/i)
    } finally {
      await prisma.organization.update({ where: { id: organizationId }, data: { planVersionId: original } })
    }
  }, 90_000)
})

describe("who can enter a WhatsApp journey", () => {
  it("lets in leads with a phone and skips the rest", async () => {
    const withPhone = await newLead("Has Phone")
    const without = await newLead("Has None", null)
    const { journey, version } = await newJourney(utilityTemplateId)
    const graph = (await prisma.journeyVersion.findUniqueOrThrow({ where: { id: version.id } })).graph as never
    const result = await enrollLeads({ organizationId, journeyId: journey.id, versionId: version.id, graph, leadIds: [withPhone.id, without.id] })
    expect(result.enrolled).toBe(1)
    expect(result.skippedNoEmail).toBe(1)
    // Take it out again, so a later run of the engine in these tests does not pick it up.
    await prisma.journeyEnrollment.deleteMany({ where: { journeyId: journey.id } })
  }, 90_000)
})

describe("human takeover", () => {
  it("puts a journey on hold, remembers the time left, and resumes it after a pause", async () => {
    const lead = await newLead("Held")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "end", new Date(Date.now() + 3 * 86_400_000))
    expect(await holdLeadAutomation({ organizationId, leadId: lead.id, reason: "person_contacted", actorId: ownerId })).toBe(1)
    const held = await reload(enrollment.id)
    expect(held).toMatchObject({ status: "ON_HOLD", heldReason: "person_contacted", heldFromStatus: "ACTIVE", nextRunAt: null })
    expect(held.heldRemainingMinutes!).toBeGreaterThan(4300)
    await runEngine()
    expect(send).not.toHaveBeenCalled()
    expect((await reload(enrollment.id)).status).toBe("ON_HOLD")

    expect(await resumeLeadAutomation({ organizationId, leadId: lead.id, actorId: ownerId })).toBe(1)
    const resumed = await reload(enrollment.id)
    expect(resumed).toMatchObject({ status: "ACTIVE", heldAt: null, heldReason: null, heldRemainingMinutes: null })
    expect(resumed.resumedAt).not.toBeNull()
    expect(resumed.nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 3 * 86_400_000 - 5 * 60_000)
    expect(await prisma.leadEvent.count({ where: { leadId: lead.id, type: { in: ["AUTOMATION_HELD", "AUTOMATION_RESUMED"] } } })).toBe(2)
  }, 90_000)

  it("gives a short pause when little time was left, so nothing lands on top of the chat", async () => {
    const lead = await newLead("Soon")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "w", new Date(Date.now() + 60_000))
    await holdLeadAutomation({ organizationId, leadId: lead.id, reason: "customer_replied" })
    await resumeLeadAutomation({ organizationId, leadId: lead.id, actorId: ownerId })
    const resumed = await reload(enrollment.id)
    expect(resumed.nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 25 * 60_000)
  }, 90_000)

  it("stops a lead's journeys for good", async () => {
    const lead = await newLead("Stopped")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "end", new Date(Date.now() + 86_400_000))
    await holdLeadAutomation({ organizationId, leadId: lead.id, reason: "person_contacted" })
    expect(await stopLeadAutomation({ organizationId, leadId: lead.id, actorId: ownerId })).toBe(1)
    expect(await reload(enrollment.id)).toMatchObject({ status: "EXITED", exitReason: "stopped_by_person" })
  }, 90_000)

  it("does not hold a journey whose owner turned that off", async () => {
    const lead = await newLead("Always On")
    const { journey, version } = await newJourney(utilityTemplateId, { holdOnHumanContact: false })
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "end", new Date(Date.now() + 86_400_000))
    expect(await holdLeadAutomation({ organizationId, leadId: lead.id, reason: "person_contacted" })).toBe(0)
    expect((await reload(enrollment.id)).status).toBe("ACTIVE")
  }, 90_000)

  it("does not hold a journey that started a moment ago, because the same action probably started it", async () => {
    const lead = await newLead("Just Started")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "w", new Date(), new Date())
    expect(await holdLeadAutomation({ organizationId, leadId: lead.id, reason: "person_contacted" })).toBe(0)
    expect((await reload(enrollment.id)).status).toBe("ACTIVE")
  }, 90_000)

  it("holds when a team member replies (the reply clock hook)", async () => {
    const lead = await newLead("Replied To")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "end", new Date(Date.now() + 86_400_000))
    await markReplied({ organizationId, leadId: lead.id, actorId: ownerId })
    expect((await reload(enrollment.id)).status).toBe("ON_HOLD")
  }, 90_000)

  it("holds when the customer writes back on WhatsApp", async () => {
    const lead = await newLead("Wrote Back", "+919811122233")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "end", new Date(Date.now() + 86_400_000))
    await processWebhook({ object: "whatsapp_business_account", entry: [{ id: "WABA-J", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "15550002222", phone_number_id: phoneNumberId }, contacts: [{ profile: { name: "Wrote Back" }, wa_id: "919811122233" }], messages: [{ from: "919811122233", id: `wamid.IN.${Date.now()}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Is it in stock?" } }] } }] }] })
    const after = await reload(enrollment.id)
    expect(after).toMatchObject({ status: "ON_HOLD", heldReason: "customer_replied" })
  }, 90_000)
})

describe("delivery reports on a journey's WhatsApp message", () => {
  it("records delivered and read the way an email step records opens", async () => {
    const lead = await newLead("Reported")
    const { journey, version } = await newJourney(utilityTemplateId)
    const enrollment = await enrollAt(lead.id, journey.id, version.id, "end", new Date(Date.now() + 86_400_000))
    const waMessageId = `wamid.REPORT.${Date.now()}`
    await prisma.whatsAppMessage.create({ data: { organizationId, accountId, leadId: lead.id, contactPhone: lead.phone!, direction: "OUTBOUND", kind: "TEMPLATE", templateName: "stock_update", status: "SENT", waMessageId } })
    await prisma.journeyMessage.create({ data: { organizationId, enrollmentId: enrollment.id, nodeId: "w", channel: "WHATSAPP", toAddress: lead.phone!, status: "SENT", providerId: waMessageId, sentAt: new Date() } })
    const status = (state: string, ts: string) => ({ object: "whatsapp_business_account", entry: [{ id: "WABA-J", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "15550002222", phone_number_id: phoneNumberId }, statuses: [{ id: waMessageId, status: state, timestamp: ts, recipient_id: lead.phone!.replace("+", "") }] } }] }] })
    await processWebhook(status("delivered", "1760000200"))
    await processWebhook(status("read", "1760000300"))
    await processWebhook(status("read", "1760000300")) // Meta repeats itself
    const events = await prisma.journeyMessageEvent.findMany({ where: { message: { enrollmentId: enrollment.id } }, orderBy: { occurredAt: "asc" } })
    expect(events.map((event) => event.type)).toEqual(["DELIVERED", "OPENED"])
  }, 90_000)
})
