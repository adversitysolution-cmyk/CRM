import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/password"
import { markDormantLeads, wakeLead } from "@/lib/dormant"
import { markReplied } from "@/lib/lead-reply"
import { recordView } from "@/lib/tracked-links"
import { processWebhook } from "@/lib/whatsapp/process"
import { runDueEnrollments } from "@/lib/journeys/engine"
import { routeLeadsToPlans } from "@/lib/journeys/plan-routing"
import { getTodayLists } from "@/lib/queries/today"
import { getTeamBoard } from "@/lib/queries/team-board"
import { loadCandidates } from "@/lib/lead-assignment"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
const day = (n: number) => new Date(Date.now() - n * 86_400_000)
let organizationId = ""
const userIds: string[] = []
let ravi = ""
let ownerId = ""
let productId = ""
let wonStageId = ""
let phoneNumberId = ""
let counter = 0

const lead = (name: string, extra: Record<string, unknown> = {}) => prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name, assignedToId: ravi, assignedAt: new Date(), receivedAt: day(120), ...extra } })
const reload = (id: string) => prisma.lead.findUniqueOrThrow({ where: { id } })

type N = { id: string; type: string; config?: Record<string, unknown> }
const graphOf = (nodes: N[], edges: [string, string][]) => ({ nodes: nodes.map((n) => ({ id: n.id, type: n.type, position: { x: 0, y: 0 }, config: n.config ?? {} })), edges: edges.map(([source, target], i) => ({ id: `e${i}`, source, target, sourceHandle: "default" })) })
async function plan(name: string, purpose: "FOLLOW_UP" | "NURTURE", graph: ReturnType<typeof graphOf>, priority = 100) {
  const journey = await prisma.journey.create({ data: { organizationId, name, status: "ACTIVE", isPlan: true, planPurpose: purpose, planPriority: priority, draftGraph: graph as Prisma.InputJsonValue } })
  const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: graph as Prisma.InputJsonValue } })
  await prisma.journey.update({ where: { id: journey.id }, data: { activeVersionId: version.id } })
  return { journey, version }
}

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userIds.push(user.id)
  ownerId = user.id
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { dormantAfterDays: 90, autoAssignLeads: false } })
  const worker = await prisma.user.create({ data: { email: `ravi-${Date.now()}@example.com`, name: "Ravi", passwordHash: await hashPassword("a-very-long-test-password") } })
  userIds.push(worker.id)
  ravi = worker.id
  await prisma.membership.create({ data: { userId: ravi, organizationId, role: "TELECALLER" } })
  productId = (await prisma.product.create({ data: { organizationId, name: "Laptop" } })).id
  const pipeline = await prisma.pipeline.create({ data: { organizationId, name: "Sales" } })
  wonStageId = (await prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "Won", position: 1, isWonStage: true } })).id
  phoneNumberId = `pn-dormant-${Date.now()}`
  await prisma.whatsAppAccount.create({ data: { organizationId, wabaId: "WABA-D", phoneNumberId, displayPhone: "+1 555 000 7777", isTest: true } })
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("setting quiet leads aside", () => {
  it("sets aside only the leads that have really gone quiet", async () => {
    const quiet = await lead("Quiet")
    const recent = await lead("Recent", { receivedAt: day(5) })
    const spokenTo = await lead("Spoken to", { lastContactedAt: day(10) })
    const looked = await lead("Looked", { lastEngagedAt: day(20) })
    const planned = await lead("Planned call", { nextFollowUpAt: new Date(Date.now() + 5 * 86_400_000) })
    const wrote = await lead("Wrote", { phone: "+919800099901" })
    await prisma.whatsAppMessage.create({ data: { organizationId, accountId: (await prisma.whatsAppAccount.findFirstOrThrow({ where: { organizationId } })).id, leadId: wrote.id, contactPhone: wrote.phone!, direction: "INBOUND", kind: "TEXT", body: "Hi", status: "RECEIVED", createdAt: day(15) } })
    const bought = await lead("Bought", { pipelineId: (await prisma.pipelineStage.findUniqueOrThrow({ where: { id: wonStageId } })).pipelineId, stageId: wonStageId })
    const inPlan = await lead("In a plan")
    const planJourney = await plan("Active plan", "FOLLOW_UP", graphOf([{ id: "t", type: "trigger.new_lead" }, { id: "w", type: "rule.wait", config: { amount: 3, unit: "days" } }, { id: "end", type: "action.end" }], [["t", "w"], ["w", "end"]]), 900)
    await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: planJourney.journey.id, versionId: planJourney.version.id, leadId: inPlan.id, currentNodeId: "w", nextRunAt: new Date(Date.now() + 86_400_000) } })

    const { marked } = await markDormantLeads({ only: organizationId })
    expect(marked).toBe(1)
    expect((await reload(quiet.id)).dormantAt).not.toBeNull()
    for (const other of [recent, spokenTo, looked, planned, wrote, bought, inPlan]) expect((await reload(other.id)).dormantAt).toBeNull()
    expect(await prisma.leadEvent.count({ where: { leadId: quiet.id, type: "LEAD_DORMANT" } })).toBe(1)
    expect(await prisma.notification.count({ where: { recipientId: ownerId, type: "LEADS_INACTIVE" } })).toBe(1)
    // Running again changes nothing.
    expect((await markDormantLeads({ only: organizationId })).marked).toBe(0)
    expect(await prisma.notification.count({ where: { recipientId: ownerId, type: "LEADS_INACTIVE" } })).toBe(1)
  }, 90_000)

  it("does nothing for a workspace that has it switched off", async () => {
    await prisma.organization.update({ where: { id: organizationId }, data: { dormantAfterDays: 0 } })
    try {
      const old = await lead("Old but allowed")
      expect((await markDormantLeads({ only: organizationId })).marked).toBe(0)
      expect((await reload(old.id)).dormantAt).toBeNull()
    } finally {
      await prisma.organization.update({ where: { id: organizationId }, data: { dormantAfterDays: 90 } })
    }
  }, 90_000)
})

describe("inactive leads are not work", () => {
  it("stay out of the Today list, the team board and the count used to share out new leads", async () => {
    const open = await lead("Still moving", { receivedAt: day(2) })
    const aside = await lead("Set aside", { dormantAt: new Date(), awaitingReplySince: null, lastContactedAt: null })
    const today = await getTodayLists({ organizationId, userId: ravi, manager: false })
    const everyone = Object.values(today).flat().map((row) => row.id)
    expect(everyone).toContain(open.id)
    expect(everyone).not.toContain(aside.id)
    const before = (await getTeamBoard(organizationId)).people.find((person) => person.userId === ravi)!
    await prisma.lead.update({ where: { id: aside.id }, data: { dormantAt: null } })
    const after = (await getTeamBoard(organizationId)).people.find((person) => person.userId === ravi)!
    expect(after.open).toBe(before.open + 1)
    await prisma.lead.update({ where: { id: aside.id }, data: { dormantAt: new Date() } })
    const candidates = await loadCandidates(prisma, organizationId, null)
    expect(candidates.find((candidate) => candidate.userId === ravi)!.openLeads).toBe(before.open)
  }, 90_000)
})

describe("waking up", () => {
  const aside = (name: string, extra: Record<string, unknown> = {}) => lead(name, { dormantAt: day(30), ...extra })

  it("wakes when the person opens a link we sent, and tells the owner", async () => {
    const person = await aside("Opens link")
    const link = await prisma.trackedLink.create({ data: { token: `tok-${Date.now()}-${++counter}`, organizationId, leadId: person.id, kind: "PRODUCT", productId } })
    await recordView(link.token, BROWSER)
    const after = await reload(person.id)
    expect(after.dormantAt).toBeNull()
    expect(after.wokeAt).not.toBeNull()
    expect(await prisma.notification.count({ where: { recipientId: ravi, type: "LEAD_WOKE_UP" } })).toBe(1)
    expect(await prisma.leadEvent.count({ where: { leadId: person.id, type: "LEAD_WOKE_UP" } })).toBe(1)
  }, 90_000)

  it("wakes when the person writes on WhatsApp", async () => {
    const person = await aside("Writes back", { phone: "+919800099902" })
    await processWebhook({ object: "whatsapp_business_account", entry: [{ id: "WABA-D", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "15550007777", phone_number_id: phoneNumberId }, contacts: [{ profile: { name: "Writes back" }, wa_id: "919800099902" }], messages: [{ from: "919800099902", id: `wamid.D.${Date.now()}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Still interested!" } }] } }] }] })
    const after = await reload(person.id)
    expect(after.dormantAt).toBeNull()
    expect(after.awaitingReplySince).not.toBeNull()
  }, 90_000)

  it("wakes quietly when a team member gets in touch, with no 'is back' note", async () => {
    const person = await aside("Called by team")
    await markReplied({ organizationId, leadId: person.id, actorId: ravi })
    expect((await reload(person.id)).dormantAt).toBeNull()
    expect(await prisma.notification.count({ where: { recipientId: ravi, type: "LEAD_WOKE_UP", body: { contains: "Called" } } })).toBe(0)
  }, 90_000)

  it("does nothing for a lead that is not set aside", async () => {
    const active = await lead("Already active", { receivedAt: day(3) })
    expect(await wakeLead({ organizationId, leadId: active.id, reason: "manual" })).toBe(false)
  }, 90_000)
})

describe("nurture plans", () => {
  const finishing = () => graphOf([{ id: "t", type: "trigger.new_lead" }, { id: "end", type: "action.end" }], [["t", "end"]])
  const nurtureGraph = () => graphOf([{ id: "t", type: "trigger.new_lead" }, { id: "w", type: "rule.wait", config: { amount: 30, unit: "days" } }, { id: "c", type: "action.call_task", config: { note: "Check in" } }, { id: "end", type: "action.end" }], [["t", "w"], ["w", "c"], ["c", "end"]])

  it("does not hand new leads a nurture plan", async () => {
    await plan("Nurture A", "NURTURE", nurtureGraph(), 10)
    const person = await lead("Brand new", { receivedAt: day(0) })
    await routeLeadsToPlans(organizationId, [person.id])
    // A new lead may get a follow-up plan, but never the nurture plan, even though that one has no rules and the highest priority.
    expect(await prisma.journeyEnrollment.count({ where: { leadId: person.id, journey: { planPurpose: "NURTURE" } } })).toBe(0)
  }, 90_000)

  it("starts nurturing a lead whose follow-up plan ran out without a purchase", async () => {
    const person = await lead("Did not buy", { receivedAt: day(14) })
    const followUp = await plan("Follow-up B", "FOLLOW_UP", finishing(), 950)
    const enrollment = await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: followUp.journey.id, versionId: followUp.version.id, leadId: person.id, currentNodeId: "end", nextRunAt: new Date() } })
    await runDueEnrollments(50, { onlyOrganizationId: organizationId })
    expect((await prisma.journeyEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status).toBe("COMPLETED")
    const nurturing = await prisma.journeyEnrollment.findMany({ where: { leadId: person.id, journey: { planPurpose: "NURTURE" } } })
    expect(nurturing).toHaveLength(1)
    expect(nurturing[0].status).toBe("ACTIVE")
    expect((await prisma.leadEvent.findFirstOrThrow({ where: { leadId: person.id, type: "PLAN_STARTED" }, orderBy: { createdAt: "desc" } })).summary).toMatch(/nurture plan/)
  }, 90_000)

  it("does not nurture someone who bought", async () => {
    const pipelineId = (await prisma.pipelineStage.findUniqueOrThrow({ where: { id: wonStageId } })).pipelineId
    const buyer = await lead("Bought during plan", { receivedAt: day(10), pipelineId, stageId: wonStageId })
    const followUp = await plan("Follow-up C", "FOLLOW_UP", finishing(), 960)
    await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: followUp.journey.id, versionId: followUp.version.id, leadId: buyer.id, currentNodeId: "end", nextRunAt: new Date() } })
    await runDueEnrollments(50, { onlyOrganizationId: organizationId })
    expect(await prisma.journeyEnrollment.count({ where: { leadId: buyer.id, journey: { planPurpose: "NURTURE" } } })).toBe(0)
  }, 90_000)

  it("does not nurture a lead that is already set aside", async () => {
    const sleeper = await lead("Already inactive", { receivedAt: day(10), dormantAt: day(1) })
    const followUp = await plan("Follow-up D", "FOLLOW_UP", finishing(), 970)
    await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: followUp.journey.id, versionId: followUp.version.id, leadId: sleeper.id, currentNodeId: "end", nextRunAt: new Date() } })
    await runDueEnrollments(50, { onlyOrganizationId: organizationId })
    expect(await prisma.journeyEnrollment.count({ where: { leadId: sleeper.id, journey: { planPurpose: "NURTURE" } } })).toBe(0)
  }, 90_000)
})
