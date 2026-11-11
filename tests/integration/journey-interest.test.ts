import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/password"
import { runDueEnrollments } from "@/lib/journeys/engine"
import { recordJourneyMessageEvent } from "@/lib/journeys/tracking"
import { queryCampaignAudience } from "@/lib/campaign-audience"
import { buildLeadWhere } from "@/lib/queries/leads"
import { getWorkerStageQueue } from "@/lib/queries/calls"
import { createOrg } from "../helpers"

vi.mock("@/lib/mailer", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/mailer")>()), emailSendingConfigured: () => true }))

// Own workspace, removed afterwards: safe on the shared test database.
let organizationId = ""
const userIds: string[] = []
let ownerId = ""
let ravi = ""
let meena = ""
let counter = 0
let journeyId = ""
let versionId = ""

type N = { id: string; type: string; config?: Record<string, unknown> }
const graphOf = (nodes: N[], edges: [string, string, string?][]) => ({
  nodes: nodes.map((node) => ({ id: node.id, type: node.type, position: { x: 0, y: 0 }, config: node.config ?? {} })),
  edges: edges.map(([source, target, handle], i) => ({ id: `e${i}`, source, target, sourceHandle: handle ?? "default" })),
})
// Email (already sent) -> wait for 2 clicks -> Clicked: mark very interested and push -> end. No click: end.
const graph = (minClicks: number, level = "VERY_INTERESTED") => graphOf(
  [{ id: "t", type: "trigger.leads" }, { id: "w", type: "rule.wait_click", config: { amount: 3, unit: "days", minClicks } }, { id: "m", type: "action.mark_interest", config: { level, push: true, note: "Offer a demo" } }, { id: "end", type: "action.end" }, { id: "end2", type: "action.end" }],
  [["t", "w"], ["w", "m", "clicked"], ["w", "end2", "timeout"], ["m", "end"]],
)

const lead = (name: string, extra: Record<string, unknown> = {}) => prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name, email: `${name.toLowerCase()}-${++counter}-${Date.now()}@example.com`, ...extra } })

/** A lead waiting on a sent email with the given clicks (seconds after sending). */
async function waiting(name: string, clickSeconds: number[], extra: Record<string, unknown> = {}) {
  const person = await lead(name, extra)
  const enrollment = await prisma.journeyEnrollment.create({ data: { organizationId, journeyId, versionId, leadId: person.id, status: "WAITING", currentNodeId: "w", nextRunAt: new Date(Date.now() + 3 * 86_400_000) } })
  const sentAt = new Date(Date.now() - 3_600_000)
  const message = await prisma.journeyMessage.create({ data: { organizationId, enrollmentId: enrollment.id, nodeId: "e", toAddress: person.email!, subject: "Hi", status: "SENT", sentAt, trackedUrl: "https://shop.example.com/offer" } })
  await prisma.journeyEnrollment.update({ where: { id: enrollment.id }, data: { waitingMessageId: message.id } })
  for (const [i, seconds] of clickSeconds.entries()) await prisma.journeyMessageEvent.create({ data: { messageId: message.id, type: "CLICKED", url: "https://shop.example.com/offer", occurredAt: new Date(sentAt.getTime() + seconds * 1000), providerEventId: `c-${message.id}-${i}` } })
  return { person, enrollment, message, sentAt }
}
const due = (enrollmentId: string) => prisma.journeyEnrollment.update({ where: { id: enrollmentId }, data: { nextRunAt: new Date(Date.now() - 1000), claimedAt: null } })
const run = () => runDueEnrollments(50, { onlyOrganizationId: organizationId })
const reloadLead = (id: string) => prisma.lead.findUniqueOrThrow({ where: { id } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userIds.push(user.id)
  ownerId = user.id
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: true } })
  for (const name of ["Ravi", "Meena"]) {
    const worker = await prisma.user.create({ data: { email: `${name}-${Date.now()}@example.com`, name, passwordHash: await hashPassword("a-very-long-test-password") } })
    userIds.push(worker.id)
    await prisma.membership.create({ data: { userId: worker.id, organizationId, role: "TELECALLER" } })
    if (name === "Ravi") ravi = worker.id; else meena = worker.id
  }
  const g = graph(2)
  const journey = await prisma.journey.create({ data: { organizationId, name: "Welcome", status: "ACTIVE", draftGraph: g as Prisma.InputJsonValue } })
  const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: g as Prisma.InputJsonValue } })
  await prisma.journey.update({ where: { id: journey.id }, data: { activeVersionId: version.id } })
  journeyId = journey.id
  versionId = version.id
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("click threshold in a journey", () => {
  it("wakes the lead only when the click count is reached", async () => {
    const { enrollment, message } = await waiting("Wake", [])
    const farOff = (await prisma.journeyEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).nextRunAt!
    // One real click: not enough for a 2-click wait, so the deadline stays.
    await recordJourneyMessageEvent(message.id, "CLICKED", "https://shop.example.com/offer")
    expect((await prisma.journeyEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).nextRunAt!.getTime()).toBe(farOff.getTime())
    // The second click reaches the threshold: the journey is woken now.
    await recordJourneyMessageEvent(message.id, "CLICKED", "https://shop.example.com/offer")
    expect((await prisma.journeyEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).nextRunAt!.getTime()).toBeLessThan(Date.now() + 5000)
  }, 90_000)

  it("takes the No click branch when the deadline passes with too few clicks", async () => {
    const { person, enrollment } = await waiting("Cold", [90])
    await due(enrollment.id)
    await run()
    expect((await prisma.journeyEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status).toBe("COMPLETED")
    expect((await reloadLead(person.id)).interestLevel).toBeNull()
  }, 90_000)

  it("ignores scanner clicks when counting", async () => {
    // Two "clicks" within 10 seconds of sending are a mail scanner, not a person.
    const { person, enrollment } = await waiting("Scanned", [2, 4])
    await due(enrollment.id)
    await run()
    expect((await reloadLead(person.id)).interestLevel).toBeNull()
    expect((await prisma.journeyEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status).toBe("COMPLETED")
  }, 90_000)
})

describe("marking a lead interested and pushing it to a telecaller", () => {
  it("gives an unowned lead to the least busy telecaller, flags it with the reason, and tells them", async () => {
    // Ravi already has two open leads; Meena has none, so Meena is the free one.
    await lead("Busy1", { assignedToId: ravi, assignedAt: new Date() })
    await lead("Busy2", { assignedToId: ravi, assignedAt: new Date() })
    const { person, enrollment } = await waiting("Keen", [60, 120, 400])
    await due(enrollment.id)
    await run()

    const after = await reloadLead(person.id)
    expect(after.interestLevel).toBe("VERY_INTERESTED")
    expect(after.interestReason).toBe("Clicked links in “Welcome” 3 times, most on shop.example.com/offer (3×). Offer a demo")
    expect(after.interestJourneyId).toBe(journeyId)
    expect(after.assignedToId).toBe(meena)
    expect(after.needsFollowUpAt).not.toBeNull()
    expect(after.nextFollowUpAt!.getTime()).toBeLessThan(Date.now() + 5000)
    const note = await prisma.notification.findFirst({ where: { recipientId: meena, type: "LEAD_INTERESTED" } })
    expect(note?.href).toBe(`/dashboard/calls/${person.id}`)
    expect(note?.title).toContain("Very interested")
    expect(await prisma.leadEvent.count({ where: { leadId: person.id, type: "INTEREST" } })).toBe(1)
    expect((await prisma.journeyEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status).toBe("COMPLETED")
  }, 120_000)

  it("keeps an already-assigned lead with its telecaller and makes it due now", async () => {
    const later = new Date(Date.now() + 5 * 86_400_000)
    const { person, enrollment } = await waiting("Owned", [60, 120], { assignedToId: ravi, assignedAt: new Date(), nextFollowUpAt: later })
    await due(enrollment.id)
    await run()
    const after = await reloadLead(person.id)
    expect(after.assignedToId).toBe(ravi)
    expect(after.interestLevel).toBe("VERY_INTERESTED")
    expect(after.nextFollowUpAt!.getTime()).toBeLessThan(Date.now() + 5000)
    expect(await prisma.notification.count({ where: { recipientId: ravi, type: "LEAD_INTERESTED" } })).toBeGreaterThanOrEqual(1)
  }, 120_000)

  it("brings an inactive lead back when it keeps clicking", async () => {
    const { person, enrollment } = await waiting("Asleep", [60, 120], { assignedToId: ravi, assignedAt: new Date(), dormantAt: new Date(Date.now() - 30 * 86_400_000) })
    await due(enrollment.id)
    await run()
    const after = await reloadLead(person.id)
    expect(after.dormantAt).toBeNull()
    expect(after.interestLevel).toBe("VERY_INTERESTED")
    expect(await prisma.leadEvent.count({ where: { leadId: person.id, type: "LEAD_WOKE_UP" } })).toBe(1)
  }, 120_000)

  it("never lowers a lead that is already Very interested", async () => {
    const g = graph(1, "INTERESTED")
    const journey = await prisma.journey.create({ data: { organizationId, name: "Softer", status: "ACTIVE", draftGraph: g as Prisma.InputJsonValue } })
    const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: g as Prisma.InputJsonValue } })
    const person = await lead("Already", { assignedToId: ravi, assignedAt: new Date(), interestLevel: "VERY_INTERESTED", interestReason: "Earlier reason" })
    const enrollment = await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: journey.id, versionId: version.id, leadId: person.id, status: "WAITING", currentNodeId: "w", nextRunAt: new Date(Date.now() - 1000) } })
    const sentAt = new Date(Date.now() - 3_600_000)
    const message = await prisma.journeyMessage.create({ data: { organizationId, enrollmentId: enrollment.id, nodeId: "e", toAddress: person.email!, status: "SENT", sentAt, trackedUrl: "https://shop.example.com/offer" } })
    await prisma.journeyEnrollment.update({ where: { id: enrollment.id }, data: { waitingMessageId: message.id } })
    await prisma.journeyMessageEvent.create({ data: { messageId: message.id, type: "CLICKED", url: "https://shop.example.com/offer", occurredAt: new Date(sentAt.getTime() + 60_000), providerEventId: `c-${message.id}` } })
    await run()
    const after = await reloadLead(person.id)
    expect(after.interestLevel).toBe("VERY_INTERESTED")
    expect(after.interestReason).toBe("Earlier reason")
  }, 120_000)

  it("tells the owner and admins when nobody can be given the lead", async () => {
    await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: false } })
    try {
      const { person, enrollment } = await waiting("Nobody", [60, 120])
      await due(enrollment.id)
      await run()
      expect((await reloadLead(person.id)).assignedToId).toBeNull()
      const note = await prisma.notification.findFirst({ where: { recipientId: ownerId, type: "LEAD_INTERESTED" } })
      expect(note?.title).toContain("has no telecaller")
    } finally {
      await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: true } })
    }
  }, 120_000)
})

describe("seeing and using the interest", () => {
  it("puts interested leads first in the telecaller's queue", async () => {
    const calm = await lead("QCalm", { assignedToId: meena, assignedAt: new Date() })
    const hot = await lead("QHot", { assignedToId: meena, assignedAt: new Date(), interestLevel: "VERY_INTERESTED", interestReason: "r" })
    const warm = await lead("QWarm", { assignedToId: meena, assignedAt: new Date(), interestLevel: "INTERESTED", interestReason: "r" })
    const membership = await prisma.membership.findFirstOrThrow({ where: { organizationId, userId: meena } })
    const { leads } = await getWorkerStageQueue(organizationId, meena, membership.id, "TELECALLER")
    const order = leads.map((item) => item.id).filter((id) => [calm.id, hot.id, warm.id].includes(id))
    expect(order).toEqual([hot.id, warm.id, calm.id])
  }, 120_000)

  it("filters the leads list by interest", async () => {
    const very = await prisma.lead.count({ where: buildLeadWhere(organizationId, { interest: "very" }, "UTC") })
    const any = await prisma.lead.count({ where: buildLeadWhere(organizationId, { interest: "any" }, "UTC") })
    const all = await prisma.lead.count({ where: buildLeadWhere(organizationId, {}, "UTC") })
    expect(very).toBeGreaterThan(0)
    expect(any).toBeGreaterThanOrEqual(very)
    expect(all).toBeGreaterThan(any)
  }, 90_000)

  it("lets a campaign audience pick only interested people", async () => {
    const mk = (name: string, interestLevel: "VERY_INTERESTED" | "INTERESTED" | null) => lead(name, { interestLevel, email: `aud-${name}-${Date.now()}@example.com` })
    const [vi1, in1, none] = await Promise.all([mk("AudVery", "VERY_INTERESTED"), mk("AudInt", "INTERESTED"), mk("AudNone", null)])
    const base = { mode: "FILTERED" as const, sourceIds: [], stages: [], leadIds: [] }
    const ids = async (interest?: "any" | "very") => (await queryCampaignAudience(organizationId, "UTC", { ...base, interest }, prisma, 500, true)).recipients.map((row) => row.id)
    expect(await ids("very")).toEqual(expect.arrayContaining([vi1.id]))
    expect(await ids("very")).not.toContain(in1.id)
    expect(await ids("any")).toEqual(expect.arrayContaining([vi1.id, in1.id]))
    expect(await ids("any")).not.toContain(none.id)
    expect(await ids()).toContain(none.id)
  }, 120_000)
})
