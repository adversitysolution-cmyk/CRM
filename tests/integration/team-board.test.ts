import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/password"
import { getTeamBoard } from "@/lib/queries/team-board"
import { getOperationsReport } from "@/lib/queries/operations-report"
import { markReplied } from "@/lib/lead-reply"
import { runOwnershipChecks } from "@/lib/ownership"
import { DEFAULT_HOURS } from "@/lib/business-hours"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
const userIds: string[] = []
let ravi = ""
let divya = ""
let ownerId = ""

async function worker(name: string) {
  const user = await prisma.user.create({ data: { email: `${name.toLowerCase()}-${Date.now()}@example.com`, name, passwordHash: await hashPassword("a-very-long-test-password") } })
  userIds.push(user.id)
  await prisma.membership.create({ data: { userId: user.id, organizationId, role: "TELECALLER" } })
  return user.id
}
const lead = (name: string, data: Record<string, unknown> = {}) => prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name, ...data } })
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000)

beforeAll(async () => {
  const { user, organization } = await createOrg({ timezone: "Asia/Kolkata" })
  userIds.push(user.id)
  ownerId = user.id
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { businessHours: DEFAULT_HOURS, autoAssignLeads: false } })
  ravi = await worker("Ravi")
  divya = await worker("Divya")
}, 60_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("the team board", () => {
  it("counts each person's live work, and the whole team's trouble spots", async () => {
    // Ravi: one customer waiting past the deadline (wrote overnight), one new lead nobody has spoken to.
    await lead("Late customer", { assignedToId: ravi, awaitingReplySince: minutesAgo(180), replyDueAt: minutesAgo(120), arrivedWhileClosed: true })
    await lead("Fresh", { assignedToId: ravi })
    // Divya: a follow-up that is due, a lead with no next step, and a lead whose automation is on hold.
    await lead("Due", { assignedToId: divya, lastContactedAt: minutesAgo(600), nextFollowUpAt: minutesAgo(30) })
    const held = await lead("Held", { assignedToId: divya, lastContactedAt: minutesAgo(60), nextFollowUpAt: new Date(Date.now() + 86_400_000) })
    const journey = await prisma.journey.create({ data: { organizationId, name: "J", status: "ACTIVE", draftGraph: {} } })
    const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: {} } })
    await prisma.journeyEnrollment.create({ data: { organizationId, journeyId: journey.id, versionId: version.id, leadId: held.id, status: "ON_HOLD", heldAt: new Date() } })
    await prisma.callLog.create({ data: { organizationId, leadId: held.id, calledById: divya, outcome: "CONNECTED", stageAfter: "CONTACTED", noFollowUpReason: "test" } })
    // Nobody owns this one.
    await lead("Orphan")

    const board = await getTeamBoard(organizationId)
    const r = board.people.find((person) => person.userId === ravi)!
    const d = board.people.find((person) => person.userId === divya)!
    expect(r).toMatchObject({ open: 2, waiting: 1, late: 1, untouched: 1, followUpsDue: 0 })
    expect(r.oldestWaitingSince).not.toBeNull()
    expect(d).toMatchObject({ open: 2, followUpsDue: 1, onHold: 1, waiting: 0 })
    expect(d.lastActiveAt).not.toBeNull()
    expect(r.lastActiveAt).toBeNull()
    expect(board.totals).toMatchObject({ unowned: 1, waiting: 1, late: 1, overnight: 1, onHold: 1 })
    expect(board.longestWaiting[0]).toMatchObject({ name: "Late customer", owner: "Ravi", late: true, overnight: true })
  }, 90_000)

  it("shows a person who is away", async () => {
    await prisma.membership.updateMany({ where: { organizationId, userId: divya }, data: { availableForLeads: false } })
    const board = await getTeamBoard(organizationId)
    expect(board.people.find((person) => person.userId === divya)!.available).toBe(false)
  }, 60_000)
})

describe("response times in the operations report", () => {
  it("measures how fast customers were answered, in working time, and who was late", async () => {
    // Ravi answers a customer who has waited 6 minutes, and one who has waited 40; Divya is late once.
    const quick = await lead("Quick", { assignedToId: ravi, awaitingReplySince: minutesAgo(6), replyDueAt: minutesAgo(-9) })
    const slow = await lead("Slow", { assignedToId: ravi, awaitingReplySince: minutesAgo(40), replyDueAt: minutesAgo(25) })
    // Always open for this test, so the waits are plain elapsed minutes.
    await prisma.organization.update({ where: { id: organizationId }, data: { businessHours: Prisma.DbNull } })
    await markReplied({ organizationId, leadId: quick.id, actorId: ravi })
    await markReplied({ organizationId, leadId: slow.id, actorId: ravi })
    await prisma.leadEvent.create({ data: { organizationId, leadId: slow.id, type: "REPLY_OVERDUE", ownerId: divya, minutes: 30, summary: "late" } })

    const today = new Date().toISOString().slice(0, 10)
    const report = await getOperationsReport(organizationId, "Asia/Kolkata", { from: today, to: today })
    const rav = report.workload.find((row) => row.id === ravi)!
    expect(rav.responses.answered).toBe(2)
    expect(rav.responses.withinTarget).toBe(1) // 6 min is within 15, 40 is not
    expect(rav.responses.averageMinutes).toBe(23)
    expect(report.workload.find((row) => row.id === divya)!.responses.late).toBe(1)
    expect(report.summary.responses.answered).toBe(2)
    expect(report.summary.targetMinutes).toBe(15)
  }, 90_000)
})

describe("the manager's daily note", () => {
  it("is sent once a day to the owner, once the team is open", async () => {
    await prisma.organization.update({ where: { id: organizationId }, data: { businessHours: DEFAULT_HOURS } })
    const morning = new Date("2026-10-20T04:30:00Z") // 10:00 local, a Tuesday
    await runOwnershipChecks({ only: organizationId, at: morning })
    await runOwnershipChecks({ only: organizationId, at: morning })
    const notes = await prisma.notification.findMany({ where: { recipientId: ownerId, type: "MANAGER_DIGEST" } })
    expect(notes).toHaveLength(1)
    expect(notes[0].body).toMatch(/waiting for a reply/)
    expect(notes[0].href).toBe("/dashboard/team-board")
  }, 90_000)

  it("is not sent while the team is closed", async () => {
    const night = new Date("2026-10-21T17:30:00Z") // 23:00 local
    await prisma.notification.deleteMany({ where: { recipientId: ownerId, type: "MANAGER_DIGEST" } })
    await runOwnershipChecks({ only: organizationId, at: night })
    expect(await prisma.notification.count({ where: { recipientId: ownerId, type: "MANAGER_DIGEST" } })).toBe(0)
  }, 90_000)
})
