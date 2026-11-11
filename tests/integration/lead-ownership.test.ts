import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/password"
import { ingestNormalizedLeads } from "@/lib/ingest"
import { markAwaitingReply, markReplied } from "@/lib/lead-reply"
import { runOwnershipChecks } from "@/lib/ownership"
import { getTodayLists } from "@/lib/queries/today"
import { DEFAULT_HOURS } from "@/lib/business-hours"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
const userIds: string[] = []
let ravi = ""
let divya = ""

async function addTelecaller(name: string) {
  const user = await prisma.user.create({ data: { email: `${name.toLowerCase()}-${Date.now()}@example.com`, name, passwordHash: await hashPassword("a-very-long-test-password") } })
  userIds.push(user.id)
  await prisma.membership.create({ data: { userId: user.id, organizationId, role: "TELECALLER" } })
  return user.id
}

const newLead = async (name: string) => {
  const result = await ingestNormalizedLeads({ organizationId, source: { type: "WEBHOOK", name: "Test" }, leads: [{ externalId: null, name, email: null, phone: null, data: {} }] })
  return result.ids[0]
}

beforeAll(async () => {
  const { user, organization } = await createOrg({ timezone: "Asia/Kolkata" })
  userIds.push(user.id)
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { businessHours: DEFAULT_HOURS } })
  ravi = await addTelecaller("Ravi")
  divya = await addTelecaller("Divya")
}, 60_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("giving every lead an owner", () => {
  it("shares new leads fairly between the available telecallers and tells each one", async () => {
    const ids = [await newLead("A"), await newLead("B"), await newLead("C"), await newLead("D")]
    const leads = await prisma.lead.findMany({ where: { id: { in: ids } } })
    expect(leads.every((lead) => lead.assignedToId !== null)).toBe(true)
    expect(leads.filter((lead) => lead.assignedToId === ravi)).toHaveLength(2)
    expect(leads.filter((lead) => lead.assignedToId === divya)).toHaveLength(2)
    expect(await prisma.leadEvent.count({ where: { organizationId, type: "ASSIGNED" } })).toBeGreaterThanOrEqual(4)
    expect(await prisma.notification.count({ where: { recipientId: ravi, type: "LEAD_ASSIGNED" } })).toBe(2)
  }, 60_000)

  it("skips a person who is away", async () => {
    await prisma.membership.updateMany({ where: { organizationId, userId: ravi }, data: { availableForLeads: false } })
    const id = await newLead("E")
    expect((await prisma.lead.findUniqueOrThrow({ where: { id } })).assignedToId).toBe(divya)
    await prisma.membership.updateMany({ where: { organizationId, userId: ravi }, data: { availableForLeads: true } })
  }, 60_000)

  it("leaves a lead alone when its source already named an owner", async () => {
    const result = await ingestNormalizedLeads({ organizationId, source: { type: "WEBHOOK", name: "Named", defaultAssigneeId: ravi }, leads: [{ externalId: null, name: "F", email: null, phone: null, data: {} }] })
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: result.ids[0] } })).assignedToId).toBe(ravi)
  }, 60_000)

  it("tells the owners, once, when nobody can receive leads", async () => {
    await prisma.membership.updateMany({ where: { organizationId, role: "TELECALLER" }, data: { availableForLeads: false } })
    const id = await newLead("G")
    expect((await prisma.lead.findUniqueOrThrow({ where: { id } })).assignedToId).toBeNull()
    await runOwnershipChecks({ only: organizationId })
    await runOwnershipChecks({ only: organizationId })
    expect(await prisma.notification.count({ where: { organizationId, type: "LEADS_UNOWNED" } })).toBe(1)
    await prisma.membership.updateMany({ where: { organizationId, role: "TELECALLER" }, data: { availableForLeads: true } })
    await runOwnershipChecks({ only: organizationId })
    expect((await prisma.lead.findUniqueOrThrow({ where: { id } })).assignedToId).not.toBeNull()
  }, 60_000)
})

describe("the Today list", () => {
  it("shows a worker only their own leads in every section, and managers everyone's", async () => {
    const mine = await newLead("Mine")
    const theirs = await newLead("Theirs")
    await prisma.lead.update({ where: { id: mine }, data: { assignedToId: ravi } })
    await prisma.lead.update({ where: { id: theirs }, data: { assignedToId: divya } })
    const owner = userIds[0]
    const worker = await getTodayLists({ organizationId, userId: ravi, manager: false })
    const everyLead = Object.values(worker).flat()
    expect(everyLead.length).toBeGreaterThan(0)
    expect(everyLead.every((lead) => lead.assignedTo?.name === "Ravi")).toBe(true)
    const manager = await getTodayLists({ organizationId, userId: owner, manager: true })
    const names = Object.values(manager).flat().map((lead) => lead.assignedTo?.name)
    expect(names).toContain("Divya")
    expect(names).toContain("Ravi")
  }, 60_000)
})

describe("the reply clock", () => {
  // Monday 22:12 in India: the team is closed. It opens at 09:00 next day, so the 15 minutes run from 09:00.
  const night = new Date("2026-10-19T16:42:00Z")

  it("counts an overnight message's deadline from opening time", async () => {
    const id = await newLead("Night")
    const { closed } = await markAwaitingReply({ organizationId, leadId: id, at: night })
    expect(closed).toBe(true)
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id } })
    expect(lead.arrivedWhileClosed).toBe(true)
    expect(lead.awaitingReplySince?.toISOString()).toBe(night.toISOString())
    expect(lead.replyDueAt?.toISOString()).toBe("2026-10-20T03:45:00.000Z")
  }, 60_000)

  it("only the first unanswered message starts the clock, and a reply stops it and records how long they waited", async () => {
    const id = await newLead("Twice")
    await markAwaitingReply({ organizationId, leadId: id, at: night })
    await markAwaitingReply({ organizationId, leadId: id, at: new Date(night.getTime() + 600_000) })
    expect((await prisma.lead.findUniqueOrThrow({ where: { id } })).awaitingReplySince?.toISOString()).toBe(night.toISOString())
    const owner = (await prisma.lead.findUniqueOrThrow({ where: { id } })).assignedToId!
    await markReplied({ organizationId, leadId: id, actorId: owner })
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id } })
    expect(lead).toMatchObject({ awaitingReplySince: null, replyDueAt: null, arrivedWhileClosed: false })
    expect(lead.lastContactedAt).not.toBeNull()
    expect(await prisma.leadEvent.count({ where: { leadId: id, type: "REPLIED" } })).toBe(1)
  }, 60_000)

  it("chases a late reply once: warns the owner and managers and hands the lead to someone else", async () => {
    const id = await newLead("Late")
    const before = (await prisma.lead.findUniqueOrThrow({ where: { id } })).assignedToId!
    await prisma.lead.update({ where: { id }, data: { awaitingReplySince: new Date(Date.now() - 3_600_000), replyDueAt: new Date(Date.now() - 1_800_000), replyEscalatedAt: null } })
    const first = await runOwnershipChecks({ only: organizationId })
    expect(first.escalated).toBeGreaterThanOrEqual(1)
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id } })
    expect(lead.replyEscalatedAt).not.toBeNull()
    expect(lead.assignedToId).not.toBe(before)
    expect(lead.replyDueAt!.getTime()).toBeGreaterThan(Date.now())
    expect(await prisma.leadEvent.count({ where: { leadId: id, type: { in: ["REPLY_OVERDUE", "REASSIGNED"] } } })).toBe(2)
    await runOwnershipChecks({ only: organizationId })
    // A second run changes nothing for this lead: it is not handed on again.
    expect((await prisma.lead.findUniqueOrThrow({ where: { id } })).assignedToId).toBe(lead.assignedToId)
    expect(await prisma.leadEvent.count({ where: { leadId: id, type: { in: ["REPLY_OVERDUE", "REASSIGNED"] } } })).toBe(2)
  }, 60_000)

  it("nudges each owner once about overnight messages after opening", async () => {
    const id = await newLead("Morning")
    await markAwaitingReply({ organizationId, leadId: id, at: night })
    // The fixed dates in this test are in the past by the wall clock; keep the late-reply check from moving the lead before the morning note.
    await prisma.lead.update({ where: { id }, data: { replyEscalatedAt: new Date() } })
    const owner = (await prisma.lead.findUniqueOrThrow({ where: { id } })).assignedToId!
    const morning = new Date("2026-10-20T04:00:00Z") // 09:30 local
    await runOwnershipChecks({ only: organizationId, at: morning })
    await runOwnershipChecks({ only: organizationId, at: morning })
    // Earlier runs in this file used the real clock, so only this morning's note is checked.
    expect(await prisma.notification.count({ where: { recipientId: owner, type: "OVERNIGHT_MESSAGES", dedupeKey: `overnight:${owner}:2026-10-20` } })).toBe(1)
  }, 60_000)
})
