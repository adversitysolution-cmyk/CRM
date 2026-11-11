import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/password"
import { routeLeadsToPlans } from "@/lib/journeys/plan-routing"
import { runDueEnrollments } from "@/lib/journeys/engine"
import { shiftNextStep, skipStep, switchPlan } from "@/lib/journeys/plan-adjust"
import { holdLeadAutomation } from "@/lib/journeys/hold"
import { ingestNormalizedLeads } from "@/lib/ingest"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
const userIds: string[] = []
let ownerId = ""
let ravi = ""
let sourceA = ""
let sourceB = ""
let productX = ""
let counter = 0

type N = { id: string; type: string; config?: Record<string, unknown> }
const graphOf = (nodes: N[], edges: [string, string, string?][]) => ({
  nodes: nodes.map((node) => ({ id: node.id, type: node.type, position: { x: 0, y: 0 }, config: node.config ?? {} })),
  edges: edges.map(([source, target, handle], i) => ({ id: `e${i}`, source, target, sourceHandle: handle ?? "default" })),
})

async function makeJourney(name: string, graph: ReturnType<typeof graphOf>, extra: { isPlan?: boolean; priority?: number; match?: unknown; status?: "ACTIVE" | "DRAFT" } = {}) {
  const status = extra.status ?? "ACTIVE"
  const journey = await prisma.journey.create({ data: { organizationId, name, status, draftGraph: graph as Prisma.InputJsonValue, isPlan: extra.isPlan ?? false, planPriority: extra.priority ?? 100, planMatch: (extra.match ?? {}) as Prisma.InputJsonValue } })
  const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: graph as Prisma.InputJsonValue } })
  if (status === "ACTIVE") await prisma.journey.update({ where: { id: journey.id }, data: { activeVersionId: version.id } })
  return { journey, version }
}
// A plan that sends nothing, so its steps need no WhatsApp template: a trigger, a wait, a call task, an end.
const simplePlan = () => graphOf([{ id: "t", type: "trigger.new_lead" }, { id: "w", type: "rule.wait", config: { amount: 2, unit: "days" } }, { id: "c", type: "action.call_task", config: { note: "Call them", dueInHours: 4 } }, { id: "end", type: "action.end" }], [["t", "w"], ["w", "c"], ["c", "end"]])

const lead = (name: string, extra: Record<string, unknown> = {}) => prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name, assignedToId: ravi, assignedAt: new Date(), ...extra } })
const plansOf = async (leadId: string) => (await prisma.journeyEnrollment.findMany({ where: { leadId, journey: { isPlan: true } }, include: { journey: { select: { name: true } } } })).map((row) => row.journey.name)
const reload = (id: string) => prisma.journeyEnrollment.findUniqueOrThrow({ where: { id } })
const runEngine = () => runDueEnrollments(50, { onlyOrganizationId: organizationId })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userIds.push(user.id)
  ownerId = user.id
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: false } })
  const worker = await prisma.user.create({ data: { email: `ravi-${Date.now()}@example.com`, name: "Ravi", passwordHash: await hashPassword("a-very-long-test-password") } })
  userIds.push(worker.id)
  ravi = worker.id
  await prisma.membership.create({ data: { userId: ravi, organizationId, role: "TELECALLER" } })
  sourceA = (await prisma.leadSource.create({ data: { organizationId, type: "WEBHOOK", name: "Instagram", token: `tk-a-${Date.now()}` } })).id
  sourceB = (await prisma.leadSource.create({ data: { organizationId, type: "WEBHOOK", name: "Walk-in", token: `tk-b-${Date.now()}` } })).id
  productX = (await prisma.product.create({ data: { organizationId, name: "Gaming laptop" } })).id
}, 60_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("giving each new lead the right plan", () => {
  it("picks the first plan whose rules fit, falls back to the catch-all, and ignores plans that are not live", async () => {
    await makeJourney("Gaming buyers", simplePlan(), { isPlan: true, priority: 10, match: { match: "all", rules: [{ field: "interest", op: "in", values: [productX] }] } })
    await makeJourney("Instagram leads", simplePlan(), { isPlan: true, priority: 20, match: { match: "all", rules: [{ field: "source", op: "in", values: [sourceA] }] } })
    await makeJourney("Everyone else", simplePlan(), { isPlan: true, priority: 90, match: {} })
    await makeJourney("Unfinished plan", simplePlan(), { isPlan: true, priority: 1, match: {}, status: "DRAFT" })

    const fromInstagram = await lead("Asha", { sourceId: sourceA })
    const walkIn = await lead("Kiran", { sourceId: sourceB })
    const gamerFromInstagram = await lead("Dev", { sourceId: sourceA })
    await prisma.leadInterest.create({ data: { organizationId, leadId: gamerFromInstagram.id, productId: productX } })

    expect(await routeLeadsToPlans(organizationId, [fromInstagram.id, walkIn.id, gamerFromInstagram.id])).toBe(3)
    expect(await plansOf(fromInstagram.id)).toEqual(["Instagram leads"])
    expect(await plansOf(walkIn.id)).toEqual(["Everyone else"])
    // Both of the first two rules fit Dev, and the earlier plan wins.
    expect(await plansOf(gamerFromInstagram.id)).toEqual(["Gaming buyers"])
    expect(await prisma.leadEvent.count({ where: { leadId: fromInstagram.id, type: "PLAN_STARTED" } })).toBe(1)
  }, 90_000)

  it("keeps a lead in one plan: asking again changes nothing", async () => {
    const person = await lead("Once", { sourceId: sourceB })
    await routeLeadsToPlans(organizationId, [person.id])
    expect(await routeLeadsToPlans(organizationId, [person.id])).toBe(0)
    expect(await plansOf(person.id)).toHaveLength(1)
  }, 90_000)

  it("starts the plan when a lead arrives by any source, alongside an ordinary journey that also reacts to new leads", async () => {
    await makeJourney("Welcome journey", graphOf([{ id: "t", type: "trigger.new_lead" }, { id: "end", type: "action.end" }], [["t", "end"]]))
    const result = await ingestNormalizedLeads({ organizationId, source: { organizationId, type: "WEBHOOK", name: "Instagram", id: sourceA, pipelineId: null, defaultAssigneeId: ravi }, leads: [{ externalId: null, name: "New Arrival", email: null, phone: null, data: {} }] })
    const id = result.ids[0]
    expect(await plansOf(id)).toEqual(["Instagram leads"])
    const all = await prisma.journeyEnrollment.findMany({ where: { leadId: id }, include: { journey: { select: { name: true } } } })
    expect(all.map((row) => row.journey.name).sort()).toEqual(["Instagram leads", "Welcome journey"])
  }, 90_000)

  it("does not give a lead a plan it cannot reach: a plan that sends WhatsApp needs a phone number", async () => {
    await makeJourney("WhatsApp only plan", graphOf([{ id: "t", type: "trigger.new_lead" }, { id: "w", type: "action.whatsapp", config: { templateId: "x" } }, { id: "end", type: "action.end" }], [["t", "w"], ["w", "end"]]), { isPlan: true, priority: 5, match: { match: "all", rules: [{ field: "source", op: "in", values: [sourceB] }] } })
    const noPhone = await lead("No Phone", { sourceId: sourceB, phone: null })
    expect(await routeLeadsToPlans(organizationId, [noPhone.id])).toBe(0)
    expect(await plansOf(noPhone.id)).toEqual([])
  }, 90_000)
})

describe("the Call task step", () => {
  it("gives the owner a call to make, sets the follow-up, tells them, and carries on", async () => {
    const person = await lead("Call Me")
    const { journey, version } = await makeJourney("Call journey", graphOf([{ id: "t", type: "trigger.leads" }, { id: "c", type: "action.call_task", config: { note: "Ask about the budget", dueInHours: 3 } }, { id: "end", type: "action.end" }], [["t", "c"], ["c", "end"]]))
    const enrollment = await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: journey.id, versionId: version.id, leadId: person.id, currentNodeId: "c", nextRunAt: new Date() } })
    await runEngine()
    const after = await prisma.lead.findUniqueOrThrow({ where: { id: person.id } })
    const hours = (after.nextFollowUpAt!.getTime() - Date.now()) / 3_600_000
    expect(hours).toBeGreaterThan(2.9)
    expect(hours).toBeLessThan(3.1)
    const note = await prisma.notification.findFirstOrThrow({ where: { recipientId: ravi, type: "CALL_TASK" } })
    expect(note.body).toBe("Ask about the budget")
    expect(await prisma.leadEvent.count({ where: { leadId: person.id, type: "CALL_TASK" } })).toBe(1)
    expect((await reload(enrollment.id)).status).toBe("COMPLETED")
  }, 90_000)

  it("never pushes a nearer follow-up later", async () => {
    const soon = new Date(Date.now() + 30 * 60_000)
    const person = await lead("Already Planned", { nextFollowUpAt: soon })
    const { journey, version } = await makeJourney("Call journey 2", graphOf([{ id: "t", type: "trigger.leads" }, { id: "c", type: "action.call_task", config: { dueInHours: 8 } }, { id: "end", type: "action.end" }], [["t", "c"], ["c", "end"]]))
    await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: journey.id, versionId: version.id, leadId: person.id, currentNodeId: "c", nextRunAt: new Date() } })
    await runEngine()
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: person.id } })).nextFollowUpAt!.getTime()).toBe(soon.getTime())
  }, 90_000)
})

describe("reacting to what the lead did", () => {
  const branching = (rule: Record<string, unknown>) => graphOf(
    [{ id: "t", type: "trigger.leads" }, { id: "check", type: "rule.condition", config: { match: "all", rules: [rule] } }, { id: "yes", type: "action.call_task", config: { note: "Hot", dueInHours: 1 } }, { id: "no", type: "action.end" }, { id: "end", type: "action.end" }],
    [["t", "check"], ["check", "yes", "yes"], ["check", "no", "no"], ["yes", "end"]],
  )
  async function run(person: { id: string }, rule: Record<string, unknown>, enrolledAt = new Date(Date.now() - 3_600_000)) {
    const { journey, version } = await makeJourney(`Reactive ${++counter}`, branching(rule))
    const enrollment = await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: journey.id, versionId: version.id, leadId: person.id, currentNodeId: "check", nextRunAt: new Date(), enrolledAt } })
    await runEngine()
    const step = await prisma.journeyStepRun.findFirstOrThrow({ where: { enrollmentId: enrollment.id, nodeId: "check" } })
    return step.outcome
  }

  it("goes the Yes way when the lead opened a link we sent, and the No way when they did not", async () => {
    const opened = await lead("Opened")
    const quiet = await lead("Quiet")
    await prisma.trackedLink.create({ data: { token: `tok-${Date.now()}-a`, organizationId, leadId: opened.id, kind: "PRODUCT", productId: productX, clickCount: 2, lastClickedAt: new Date() } })
    expect(await run(opened, { field: "link_opened", op: "true" })).toBe("yes")
    expect(await run(quiet, { field: "link_opened", op: "true" })).toBe("no")
  }, 90_000)

  it("ignores a link opened before the lead joined the journey", async () => {
    const early = await lead("Early")
    await prisma.trackedLink.create({ data: { token: `tok-${Date.now()}-b`, organizationId, leadId: early.id, kind: "PRODUCT", productId: productX, clickCount: 1, lastClickedAt: new Date(Date.now() - 5 * 86_400_000) } })
    expect(await run(early, { field: "link_opened", op: "true" })).toBe("no")
  }, 90_000)

  it("notices a WhatsApp message since joining", async () => {
    const wrote = await lead("Wrote", { phone: "+919876500011" })
    const silent = await lead("Silent", { phone: "+919876500012" })
    const account = await prisma.whatsAppAccount.create({ data: { organizationId, wabaId: "WABA-P", phoneNumberId: `pn-plans-${Date.now()}`, displayPhone: "+1 555 000 4444", isTest: true } })
    await prisma.whatsAppMessage.create({ data: { organizationId, accountId: account.id, leadId: wrote.id, contactPhone: wrote.phone!, direction: "INBOUND", kind: "TEXT", body: "Hello", status: "RECEIVED" } })
    expect(await run(wrote, { field: "replied", op: "true" })).toBe("yes")
    expect(await run(silent, { field: "replied", op: "true" })).toBe("no")
  }, 90_000)

  it("goes by the product the lead asked about", async () => {
    const asked = await lead("Asked")
    await prisma.leadInterest.create({ data: { organizationId, leadId: asked.id, productId: productX } })
    expect(await run(asked, { field: "interest", op: "in", values: [productX] })).toBe("yes")
    expect(await run(await lead("Did Not Ask"), { field: "interest", op: "in", values: [productX] })).toBe("no")
  }, 90_000)
})

describe("adjusting one lead's place in a plan", () => {
  async function inPlan(name: string, nodeId = "w", nextRunAt = new Date(Date.now() + 2 * 86_400_000)) {
    const person = await lead(name)
    const { journey, version } = await makeJourney(`Adjust ${++counter}`, simplePlan(), { isPlan: true, priority: 500 })
    const enrollment = await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: journey.id, versionId: version.id, leadId: person.id, currentNodeId: nodeId, nextRunAt } })
    return { person, journey, enrollment }
  }

  it("moves the next step later or earlier, but never into the past", async () => {
    const { person, enrollment } = await inPlan("Shift")
    const base = (await reload(enrollment.id)).nextRunAt!.getTime()
    expect((await shiftNextStep({ organizationId, leadId: person.id, enrollmentId: enrollment.id, days: 3, actorId: ravi })).ok).toBe(true)
    expect((await reload(enrollment.id)).nextRunAt!.getTime()).toBe(base + 3 * 86_400_000)
    await shiftNextStep({ organizationId, leadId: person.id, enrollmentId: enrollment.id, days: -30, actorId: ravi })
    const earliest = (await reload(enrollment.id)).nextRunAt!.getTime()
    expect(earliest).toBeGreaterThan(Date.now())
    expect(earliest).toBeLessThan(Date.now() + 2 * 60_000)
    expect(await prisma.leadEvent.count({ where: { leadId: person.id, type: "PLAN_ADJUSTED" } })).toBe(2)
  }, 90_000)

  it("moves the time left on a plan that is on hold", async () => {
    const { person, enrollment } = await inPlan("Shift held", "w", new Date(Date.now() + 86_400_000))
    await prisma.journeyEnrollment.update({ where: { id: enrollment.id }, data: { enrolledAt: new Date(Date.now() - 3_600_000) } })
    await holdLeadAutomation({ organizationId, leadId: person.id, reason: "customer_replied" })
    const before = (await reload(enrollment.id)).heldRemainingMinutes!
    await shiftNextStep({ organizationId, leadId: person.id, enrollmentId: enrollment.id, days: 1, actorId: ravi })
    expect((await reload(enrollment.id)).heldRemainingMinutes).toBe(before + 1440)
  }, 90_000)

  it("refuses a move of zero or more than 30 days", async () => {
    const { person, enrollment } = await inPlan("Bad shift")
    expect((await shiftNextStep({ organizationId, leadId: person.id, enrollmentId: enrollment.id, days: 0, actorId: ravi })).ok).toBe(false)
    expect((await shiftNextStep({ organizationId, leadId: person.id, enrollmentId: enrollment.id, days: 31, actorId: ravi })).ok).toBe(false)
  }, 90_000)

  it("skips the current step and carries on from the next", async () => {
    const { person, enrollment } = await inPlan("Skip", "w")
    expect((await skipStep({ organizationId, leadId: person.id, enrollmentId: enrollment.id, actorId: ravi })).ok).toBe(true)
    const after = await reload(enrollment.id)
    expect(after.currentNodeId).toBe("c")
    expect(after.nextRunAt!.getTime()).toBeLessThan(Date.now() + 2 * 60_000)
  }, 90_000)

  it("refuses to skip a yes/no decision", async () => {
    const person = await lead("Decision")
    const graph = graphOf([{ id: "t", type: "trigger.leads" }, { id: "check", type: "rule.condition", config: { match: "all", rules: [{ field: "phone", op: "set" }] } }, { id: "a", type: "action.end" }, { id: "b", type: "action.end" }], [["t", "check"], ["check", "a", "yes"], ["check", "b", "no"]])
    const { journey, version } = await makeJourney(`Decision ${++counter}`, graph, { isPlan: true, priority: 500 })
    const enrollment = await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: journey.id, versionId: version.id, leadId: person.id, currentNodeId: "check", nextRunAt: new Date(Date.now() + 86_400_000) } })
    expect((await skipStep({ organizationId, leadId: person.id, enrollmentId: enrollment.id, actorId: ravi })).ok).toBe(false)
  }, 90_000)

  it("moves a lead to another plan, marks the old one as switched, and will not take the lead back to a plan it was already on", async () => {
    const { person, journey: first, enrollment } = await inPlan("Switch")
    const { journey: second } = await makeJourney(`Target ${++counter}`, simplePlan(), { isPlan: true, priority: 600 })
    expect((await switchPlan({ organizationId, leadId: person.id, toJourneyId: first.id, actorId: ravi })).ok).toBe(false) // already on it
    expect((await switchPlan({ organizationId, leadId: person.id, toJourneyId: second.id, actorId: ravi })).ok).toBe(true)
    expect(await reload(enrollment.id)).toMatchObject({ status: "EXITED", exitReason: "switched_plan" })
    expect(await prisma.journeyEnrollment.count({ where: { leadId: person.id, journeyId: second.id, status: "ACTIVE" } })).toBe(1)
    expect((await switchPlan({ organizationId, leadId: person.id, toJourneyId: first.id, actorId: ravi })).ok).toBe(false) // been there before
  }, 90_000)

  it("refuses a plan that is not live", async () => {
    const person = await lead("Draft target")
    const { journey } = await makeJourney(`Draft ${++counter}`, simplePlan(), { isPlan: true, status: "DRAFT" })
    expect((await switchPlan({ organizationId, leadId: person.id, toJourneyId: journey.id, actorId: ownerId })).ok).toBe(false)
  }, 90_000)
})
