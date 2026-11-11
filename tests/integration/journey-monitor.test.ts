import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/mailer", () => ({ sendMail: vi.fn() }))
vi.mock("@/lib/auth", () => ({ requireOrg: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { sendMail } from "@/lib/mailer"
import { runDueEnrollments } from "@/lib/journeys/engine"
import { enrollLeads } from "@/lib/journeys/enroll"
import { recordJourneyMessageEvent } from "@/lib/journeys/tracking"
import { getJourneyStats } from "@/lib/queries/journey-stats"
import { getEnrollmentTimelineAction, getJourneyLiveStats, removeFromJourney, retryEnrollment } from "@/actions/journey-monitor"
import type { JourneyGraph } from "@/lib/journeys/graph"

const marker = `journey-monitor-${Date.now()}`
const send = vi.mocked(sendMail)
const auth = vi.mocked(requireOrg)
const LINK = "https://example.com/book"
const email = (senderId: string, subject: string) => ({ senderId, subject, clickMode: "main", mainLink: LINK, links: [LINK], html: `<a href="${LINK}">Book</a>`, text: "Hi", design: { mode: "HTML", blocks: [], simpleText: "", customHtml: "<p>Hi there</p>" } })
let ctx: { orgId: string; otherOrgId: string; userId: string; journeyId: string; versionId: string; graph: JourneyGraph }
const as = (role: string, orgId = ctx.orgId) => auth.mockResolvedValue({ user: { id: ctx.userId }, organization: { id: orgId, timezone: "UTC" }, membership: { role } } as never)
let counter = 0
async function lead() { counter++; return prisma.lead.create({ data: { organizationId: ctx.orgId, sourceType: "WEBHOOK", sourceName: "Website", name: `Lead ${counter}`, email: `m${counter}-${Date.now()}@example.test` } }) }
async function enroll(leadId: string) {
  await enrollLeads({ organizationId: ctx.orgId, journeyId: ctx.journeyId, versionId: ctx.versionId, graph: ctx.graph, leadIds: [leadId] })
  return prisma.journeyEnrollment.findFirstOrThrow({ where: { journeyId: ctx.journeyId, leadId } })
}
const run = () => runDueEnrollments(200)
const reload = (id: string) => prisma.journeyEnrollment.findUniqueOrThrow({ where: { id } })

describe("journey monitoring", () => {
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { name: { startsWith: marker } } })
    await prisma.user.deleteMany({ where: { email: `${marker}@example.test` } })
  })
  beforeEach(() => { send.mockReset(); send.mockResolvedValue({ ok: true, messageId: "m1" }); if (ctx) as("OWNER") })

  it("sets up", async () => {
    const org = await prisma.organization.create({ data: { name: marker, companyType: "Software" } })
    const other = await prisma.organization.create({ data: { name: `${marker}-other`, companyType: "Software" } })
    const user = await prisma.user.create({ data: { email: `${marker}@example.test`, name: "Owner", passwordHash: "x" } })
    await prisma.membership.create({ data: { userId: user.id, organizationId: org.id, role: "OWNER" } })
    const sender = await prisma.campaignSender.create({ data: { organizationId: org.id, name: "Acme", email: "sales@acme.test", verifiedAt: new Date() } })
    const n = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, config })
    const graph = {
      nodes: [n("t", "trigger.leads"), n("e1", "action.email", email(sender.id, "Hello")), n("w", "rule.wait_click", { amount: 2, unit: "days" }), n("f", "action.follow_up"), n("e2", "action.email", email(sender.id, "Second")), n("end1", "action.end"), n("end2", "action.end")],
      edges: [
        { id: "a", source: "t", target: "e1", sourceHandle: "default" }, { id: "b", source: "e1", target: "w", sourceHandle: "default" },
        { id: "c", source: "w", target: "f", sourceHandle: "clicked" }, { id: "d", source: "w", target: "e2", sourceHandle: "timeout" },
        { id: "e", source: "f", target: "end1", sourceHandle: "default" }, { id: "f", source: "e2", target: "end2", sourceHandle: "default" },
      ],
    } as JourneyGraph
    const journey = await prisma.journey.create({ data: { organizationId: org.id, name: "Monitor test", status: "ACTIVE" } })
    const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: graph as unknown as Prisma.InputJsonValue } })
    ctx = { orgId: org.id, otherOrgId: other.id, userId: user.id, journeyId: journey.id, versionId: version.id, graph }
    as("OWNER")
  }, 60_000)

  it("reports accurate per-step and overall numbers, counting only real clicks", async () => {
    const clicker = await enroll((await lead()).id)
    const timeout = await enroll((await lead()).id)
    const scanner = await enroll((await lead()).id)
    await run()
    const msg = async (id: string) => prisma.journeyMessage.findFirstOrThrow({ where: { enrollmentId: id, nodeId: "e1" } })
    // Clicker: a real click on the main link.
    await prisma.journeyMessage.update({ where: { id: (await msg(clicker.id)).id }, data: { sentAt: new Date(Date.now() - 120_000) } })
    await recordJourneyMessageEvent((await msg(clicker.id)).id, "CLICKED", LINK)
    // Scanner: clicks the link instantly (ignored). Timeout: clicks a different link (ignored).
    await recordJourneyMessageEvent((await msg(scanner.id)).id, "CLICKED", LINK)
    await prisma.journeyMessage.update({ where: { id: (await msg(timeout.id)).id }, data: { sentAt: new Date(Date.now() - 120_000) } })
    await recordJourneyMessageEvent((await msg(timeout.id)).id, "CLICKED", "https://example.com/other")
    await recordJourneyMessageEvent((await msg(timeout.id)).id, "OPENED")
    await run()   // clicker completes via Clicked branch
    await prisma.journeyEnrollment.updateMany({ where: { id: { in: [timeout.id, scanner.id] } }, data: { nextRunAt: new Date(Date.now() - 1000), claimedAt: null } })
    await run()   // the other two take No click and get the second email
    const stats = await getJourneyStats(ctx.orgId, ctx.journeyId)
    expect(stats.totals.all).toBe(3)
    expect(stats.totals.COMPLETED).toBe(3)
    expect(stats.emails).toMatchObject({ sent: 5, failed: 0, clicked: 1, opened: 1 })
    expect(stats.followUps).toBe(1)
    expect(stats.nodes.e1).toMatchObject({ sent: 3, clicked: 1, done: 3 })
    expect(stats.nodes.e2).toMatchObject({ sent: 2, done: 2 })
    expect(stats.nodes.w).toMatchObject({ branchClicked: 1, branchTimeout: 2 })
    expect(stats.nodes.t).toMatchObject({ done: 3 })
    expect(await getJourneyLiveStats(ctx.journeyId)).toMatchObject({ totals: { all: 3 } })
    const timeline = await getEnrollmentTimelineAction(clicker.id)
    const titles = timeline!.items.map((i) => i.title)
    // (the test back-dates sentAt, so assert content rather than order)
    expect(titles).toEqual(expect.arrayContaining(["Entered the journey", "Email sent: Hello", "Clicked a link", "Clicked the link: took the Clicked branch", "Journey completed"]))
  }, 180_000)

  it("shows failures, retries them, resolves an unknown delivery and removes leads without resurrecting them", async () => {
    const failing = await enroll((await lead()).id)
    send.mockResolvedValueOnce({ ok: false, reason: "not_configured", message: "SMTP isn't configured yet." })
    await run()
    expect((await reload(failing.id)).status).toBe("FAILED")
    expect((await getJourneyStats(ctx.orgId, ctx.journeyId)).totals.FAILED).toBe(1)
    expect((await getJourneyStats(ctx.orgId, ctx.journeyId)).nodes.e1.failed).toBeGreaterThanOrEqual(1)
    expect(await retryEnrollment(failing.id)).toEqual({ ok: true })
    await run()
    expect((await reload(failing.id)).status).toBe("WAITING")
    expect((await retryEnrollment(failing.id)).ok).toBe(false)

    // Unknown delivery: a plain retry is refused; "delivered" continues without sending; "resend" sends again.
    const a = await enroll((await lead()).id), b = await enroll((await lead()).id)
    for (const e of [a, b]) await prisma.journeyMessage.create({ data: { organizationId: ctx.orgId, enrollmentId: e.id, nodeId: "e1", toAddress: "x@example.test", status: "QUEUED" } })
    send.mockClear()
    await run()
    expect((await reload(a.id)).status).toBe("FAILED")
    expect((await retryEnrollment(a.id)).ok).toBe(false)
    expect((await getEnrollmentTimelineAction(a.id))?.unknownDelivery).toBe(true)
    expect(await retryEnrollment(a.id, "mark_sent")).toEqual({ ok: true })
    expect(await retryEnrollment(b.id, "resend")).toEqual({ ok: true })
    await run()
    expect(send).toHaveBeenCalledTimes(1)               // only b was resent
    expect((await reload(a.id)).status).toBe("WAITING")  // a continued to wait
    expect((await reload(b.id)).status).toBe("WAITING")

    // Removing a lead stops it for good, even if a worker is mid-run.
    expect(await removeFromJourney(a.id)).toEqual({ ok: true })
    await prisma.journeyEnrollment.update({ where: { id: a.id }, data: { nextRunAt: new Date(Date.now() - 1000) } })
    await run()
    expect((await reload(a.id)).status).toBe("EXITED")
    expect((await reload(a.id)).exitReason).toBe("removed_manually")
    expect((await removeFromJourney(a.id)).ok).toBe(false)
  }, 180_000)

  it("keeps everything inside the workspace and behind owner/admin access", async () => {
    const mine = await prisma.journeyEnrollment.findFirstOrThrow({ where: { journeyId: ctx.journeyId } })
    as("OWNER", ctx.otherOrgId)
    expect(await getJourneyLiveStats(ctx.journeyId)).toBeNull()
    expect(await getEnrollmentTimelineAction(mine.id)).toBeNull()
    expect((await retryEnrollment(mine.id)).ok).toBe(false)
    expect((await removeFromJourney(mine.id)).ok).toBe(false)
    as("TELECALLER")
    await expect(getJourneyLiveStats(ctx.journeyId)).rejects.toThrow(/owners and admins/)
    await expect(getEnrollmentTimelineAction(mine.id)).rejects.toThrow(/owners and admins/)
  }, 60_000)
})
