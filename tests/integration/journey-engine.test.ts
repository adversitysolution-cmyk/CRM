import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/mailer", () => ({ sendMail: vi.fn() }))

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { sendMail } from "@/lib/mailer"
import { runDueEnrollments } from "@/lib/journeys/engine"
import { enrollLeads } from "@/lib/journeys/enroll"
import { recordJourneyMessageEvent } from "@/lib/journeys/tracking"
import type { JourneyGraph } from "@/lib/journeys/graph"

// Real database, mocked SMTP. Everything hangs off one workspace that is
// deleted (cascading) afterwards.
const marker = `journey-engine-${Date.now()}`
const send = vi.mocked(sendMail)
const LINK = "https://example.com/book"
const email = (extra: Record<string, unknown> = {}) => ({
  senderId: "", subject: "Hello", clickMode: "main", mainLink: LINK, links: [LINK],
  html: `<p>Hi</p><a href="${LINK}">Book</a>`, text: "Hi", design: { mode: "HTML", blocks: [], simpleText: "", customHtml: "<p>Hi there</p>" }, ...extra,
})
let ctx: { orgId: string; senderId: string; versionId: string; journeyId: string; graph: JourneyGraph }
let counter = 0

async function newLead(data: Record<string, unknown> = {}) {
  counter++
  return prisma.lead.create({ data: { organizationId: ctx.orgId, sourceType: "WEBHOOK", sourceName: "Website", name: `Lead ${counter}`, email: `lead${counter}-${Date.now()}@example.test`, ...data } })
}
async function enroll(leadId: string) {
  await enrollLeads({ organizationId: ctx.orgId, journeyId: ctx.journeyId, versionId: ctx.versionId, graph: ctx.graph, leadIds: [leadId] })
  return prisma.journeyEnrollment.findFirstOrThrow({ where: { journeyId: ctx.journeyId, leadId } })
}
const reload = (id: string) => prisma.journeyEnrollment.findUniqueOrThrow({ where: { id } })
const makeDue = (id: string) => prisma.journeyEnrollment.update({ where: { id }, data: { nextRunAt: new Date(Date.now() - 1000), claimedAt: null } })
async function run() { return runDueEnrollments(200) }

describe("journey engine", () => {
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { name: marker } })
    // Users are not owned by the workspace, so remove the ones this test made.
    await prisma.user.deleteMany({ where: { OR: [{ email: `${marker}@example.test` }, { email: { startsWith: `caller-${marker}` } }] } })
  })
  beforeEach(() => { send.mockReset(); send.mockResolvedValue({ ok: true, messageId: "m1" }) })

  it("sets up", async () => {
    const org = await prisma.organization.create({ data: { name: marker, companyType: "Software" } })
    const owner = await prisma.user.create({ data: { email: `${marker}@example.test`, name: "Owner", passwordHash: "x" } })
    await prisma.membership.create({ data: { userId: owner.id, organizationId: org.id, role: "OWNER" } })
    const sender = await prisma.campaignSender.create({ data: { organizationId: org.id, name: "Acme", email: "sales@acme.test", verifiedAt: new Date() } })
    const graph: JourneyGraph = {
      nodes: [
        { id: "t", type: "trigger.leads", position: { x: 0, y: 0 }, config: {} },
        { id: "e1", type: "action.email", position: { x: 0, y: 0 }, config: email({ senderId: sender.id }) },
        { id: "w", type: "rule.wait_click", position: { x: 0, y: 0 }, config: { amount: 2, unit: "days" } },
        { id: "f", type: "action.follow_up", position: { x: 0, y: 0 }, config: { note: "Hot lead" } },
        { id: "e2", type: "action.email", position: { x: 0, y: 0 }, config: email({ senderId: sender.id, subject: "Second try" }) },
        { id: "end1", type: "action.end", position: { x: 0, y: 0 }, config: {} },
        { id: "end2", type: "action.end", position: { x: 0, y: 0 }, config: {} },
      ],
      edges: [
        { id: "a", source: "t", target: "e1", sourceHandle: "default" },
        { id: "b", source: "e1", target: "w", sourceHandle: "default" },
        { id: "c", source: "w", target: "f", sourceHandle: "clicked" },
        { id: "d", source: "w", target: "e2", sourceHandle: "timeout" },
        { id: "e", source: "f", target: "end1", sourceHandle: "default" },
        { id: "f", source: "e2", target: "end2", sourceHandle: "default" },
      ],
    }
    const journey = await prisma.journey.create({ data: { organizationId: org.id, name: "Engine test", status: "ACTIVE" } })
    const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: graph as unknown as Prisma.InputJsonValue } })
    ctx = { orgId: org.id, senderId: sender.id, versionId: version.id, journeyId: journey.id, graph }
    expect(ctx.versionId).toBeTruthy()
  }, 60_000)

  it("sends, waits, and takes the Clicked branch after a real click, flagging the lead and notifying the owner", async () => {
    const lead = await newLead()
    const enrollment = await enroll(lead.id)
    await run()
    expect(send).toHaveBeenCalledTimes(1)
    const call = send.mock.calls[0][0]
    expect(call.subject).toBe("Hello")
    expect(call.html).toContain("/api/journeys/click/")
    expect(call.html).not.toContain(`href="${LINK}"`)
    expect(call.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click")
    const waiting = await reload(enrollment.id)
    expect(waiting.status).toBe("WAITING")
    expect(waiting.currentNodeId).toBe("w")
    const message = await prisma.journeyMessage.findFirstOrThrow({ where: { enrollmentId: enrollment.id } })
    expect(message.status).toBe("SENT")
    expect(message.trackedUrl).toBe(LINK)
    // Nothing is due yet, so another tick sends nothing.
    await run()
    expect(send).toHaveBeenCalledTimes(1)
    // A scanner-speed click (within seconds of sending) does not wake the lead.
    await recordJourneyMessageEvent(message.id, "CLICKED", LINK)
    expect((await reload(enrollment.id)).nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 60_000)
    // A real click later does.
    await prisma.journeyMessage.update({ where: { id: message.id }, data: { sentAt: new Date(Date.now() - 120_000) } })
    await prisma.journeyMessageEvent.deleteMany({ where: { messageId: message.id, type: "CLICKED" } })
    await recordJourneyMessageEvent(message.id, "CLICKED", LINK)
    expect((await reload(enrollment.id)).nextRunAt!.getTime()).toBeLessThanOrEqual(Date.now() + 1000)
    await run()
    const done = await reload(enrollment.id)
    expect(done.status).toBe("COMPLETED")
    expect(send).toHaveBeenCalledTimes(1)
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).needsFollowUpAt).not.toBeNull()
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).stage).toBe("NEW")
    const notes = await prisma.notification.findMany({ where: { organizationId: ctx.orgId, type: "journey_follow_up" } })
    expect(notes.length).toBeGreaterThanOrEqual(1)
    const runs = await prisma.journeyStepRun.findMany({ where: { enrollmentId: enrollment.id }, orderBy: { createdAt: "asc" } })
    expect(runs.map((r) => r.nodeId)).toEqual(expect.arrayContaining(["t", "e1", "w", "f", "end1"]))
  }, 120_000)

  it("takes the No click branch when the deadline passes and sends the second email once", async () => {
    const lead = await newLead()
    const enrollment = await enroll(lead.id)
    await run()
    expect(send).toHaveBeenCalledTimes(1)
    // A click on a different link never counts in "main" mode.
    const message = await prisma.journeyMessage.findFirstOrThrow({ where: { enrollmentId: enrollment.id } })
    await prisma.journeyMessage.update({ where: { id: message.id }, data: { sentAt: new Date(Date.now() - 120_000) } })
    await recordJourneyMessageEvent(message.id, "CLICKED", "https://example.com/other")
    expect((await reload(enrollment.id)).nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 60_000)
    await makeDue(enrollment.id)
    await run()
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[1][0].subject).toBe("Second try")
    expect((await reload(enrollment.id)).status).toBe("COMPLETED")
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).needsFollowUpAt).toBeNull()
  }, 120_000)

  it("never sends the same step twice and never resends an unknown outcome", async () => {
    const lead = await newLead()
    const enrollment = await enroll(lead.id)
    await run()
    expect(send).toHaveBeenCalledTimes(1)
    // Pretend the worker crashed after sending: replay the same step.
    await prisma.journeyEnrollment.update({ where: { id: enrollment.id }, data: { status: "ACTIVE", currentNodeId: "e1", waitingMessageId: null, nextRunAt: new Date(Date.now() - 1000), claimedAt: null } })
    await run()
    expect(send).toHaveBeenCalledTimes(1)
    // A QUEUED leftover means the SMTP outcome is unknown: fail loudly instead of resending.
    const other = await newLead()
    const second = await enroll(other.id)
    await prisma.journeyMessage.create({ data: { organizationId: ctx.orgId, enrollmentId: second.id, nodeId: "e1", toAddress: other.email!, status: "QUEUED" } })
    await run()
    expect(send).toHaveBeenCalledTimes(1)
    const failed = await reload(second.id)
    expect(failed.status).toBe("FAILED")
    expect(failed.lastError).toMatch(/outcome unknown/)
  }, 120_000)

  it("retries transient SMTP failures and fails permanently when SMTP is not configured", async () => {
    const lead = await newLead()
    const enrollment = await enroll(lead.id)
    send.mockResolvedValueOnce({ ok: false, reason: "send_failed", message: "temporary" })
    await run()
    const retrying = await reload(enrollment.id)
    expect(retrying.status).toBe("ACTIVE")
    expect(retrying.lastError).toBe("temporary")
    expect(retrying.nextRunAt!.getTime()).toBeGreaterThan(Date.now())
    expect((await prisma.journeyMessage.findFirstOrThrow({ where: { enrollmentId: enrollment.id } })).status).toBe("FAILED")
    await makeDue(enrollment.id)
    await run()
    expect(send).toHaveBeenCalledTimes(2)
    expect((await reload(enrollment.id)).status).toBe("WAITING")

    const other = await enroll((await newLead()).id)
    send.mockResolvedValueOnce({ ok: false, reason: "not_configured", message: "SMTP isn't configured yet." })
    await run()
    expect((await reload(other.id)).status).toBe("FAILED")
  }, 120_000)

  it("skips closed, unsubscribed, contacted and email-less leads, and ignores paused journeys", async () => {
    const closed = await enroll((await newLead({ stage: "LOST" })).id)
    const unsub = await newLead()
    await prisma.campaignSuppression.create({ data: { organizationId: ctx.orgId, emailNormalized: unsub.email!.toLowerCase(), reason: "UNSUBSCRIBED" } })
    const unsubscribed = await enroll(unsub.id)
    const pendingConsent = await newLead()
    await prisma.emailConsent.create({ data: { organizationId: ctx.orgId, emailNormalized: pendingConsent.email!.toLowerCase(), status: "PENDING" } })
    const notConfirmed = await enroll(pendingConsent.id)
    const called = await newLead()
    const calledEnrollment = await enroll(called.id)
    const caller = await prisma.user.create({ data: { email: `caller-${marker}@example.test`, name: "Caller", passwordHash: "x" } })
    await prisma.callLog.create({ data: { leadId: called.id, organizationId: ctx.orgId, calledById: caller.id, outcome: "CONNECTED", stageAfter: "CONTACTED", noFollowUpReason: "test" } })
    const noEmail = await newLead({ email: null })
    const result = await enrollLeads({ organizationId: ctx.orgId, journeyId: ctx.journeyId, versionId: ctx.versionId, graph: ctx.graph, leadIds: [noEmail.id, closed.leadId] })
    expect(result).toEqual({ enrolled: 0, skippedNoEmail: 1, alreadyEnrolled: 1 })
    const paused = await enroll((await newLead()).id)
    await prisma.journey.update({ where: { id: ctx.journeyId }, data: { status: "PAUSED" } })
    await run()
    expect(send).not.toHaveBeenCalled()
    expect((await reload(paused.id)).status).toBe("ACTIVE")
    await prisma.journey.update({ where: { id: ctx.journeyId }, data: { status: "ACTIVE" } })
    await run()
    expect((await reload(closed.id)).exitReason).toBe("lead_closed")
    expect((await reload(unsubscribed.id)).exitReason).toBe("unsubscribed")
    expect((await reload(notConfirmed.id)).exitReason).toBe("unsubscribed")
    expect((await reload(calledEnrollment.id)).exitReason).toBe("call_logged")
    expect((await reload(paused.id)).status).toBe("WAITING")
    expect(send).toHaveBeenCalledTimes(1)
  }, 180_000)
})
