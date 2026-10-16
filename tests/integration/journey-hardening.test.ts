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
import { POST as webhook } from "@/app/api/webhooks/email-events/route"
import { bulkAssignLeads } from "@/actions/calls"
import { listLeadsPage } from "@/lib/queries/leads"
import type { JourneyGraph } from "@/lib/journeys/graph"

const marker = `journey-hardening-${Date.now()}`
const send = vi.mocked(sendMail)
const auth = vi.mocked(requireOrg)
const SECRET = "test-bounce-secret-0123456789"
const LINK = "https://example.com/book"
let ctx: { orgId: string; otherOrgId: string; userId: string; telecallerId: string; senderId: string; j1: { id: string; v: string }; j2: { id: string; v: string }; graph: JourneyGraph }
let counter = 0

const n = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, config })
async function lead(email?: string) { counter++; return prisma.lead.create({ data: { organizationId: ctx.orgId, sourceType: "WEBHOOK", sourceName: "Website", name: `Lead ${counter}`, email: email ?? `h${counter}-${Date.now()}@example.test` } }) }
async function enroll(j: { id: string; v: string }, leadId: string) {
  await enrollLeads({ organizationId: ctx.orgId, journeyId: j.id, versionId: j.v, graph: ctx.graph, leadIds: [leadId] })
  return prisma.journeyEnrollment.findFirstOrThrow({ where: { journeyId: j.id, leadId } })
}
const reload = (id: string) => prisma.journeyEnrollment.findUniqueOrThrow({ where: { id } })
const post = (body: unknown, token: string | null = SECRET) => webhook(new Request("http://localhost:3000/api/webhooks/email-events", { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: typeof body === "string" ? body : JSON.stringify(body) }))

describe("journey hardening", () => {
  afterAll(async () => {
    delete process.env.JOURNEY_DAILY_EMAIL_LIMIT; delete process.env.BOUNCE_WEBHOOK_SECRET
    await prisma.organization.deleteMany({ where: { name: { startsWith: marker } } })
    await prisma.user.deleteMany({ where: { email: { startsWith: marker } } })
  })
  beforeEach(() => { send.mockReset(); send.mockResolvedValue({ ok: true, messageId: `<id-${Math.random().toString(36).slice(2)}@mail.test>` }); delete process.env.JOURNEY_DAILY_EMAIL_LIMIT; process.env.BOUNCE_WEBHOOK_SECRET = SECRET })

  it("sets up", async () => {
    const org = await prisma.organization.create({ data: { name: marker, companyType: "Software" } })
    const other = await prisma.organization.create({ data: { name: `${marker}-other`, companyType: "Software" } })
    const owner = await prisma.user.create({ data: { email: `${marker}-owner@example.test`, name: "Owner", passwordHash: "x" } })
    const tele = await prisma.user.create({ data: { email: `${marker}-tele@example.test`, name: "Tele", passwordHash: "x" } })
    await prisma.membership.create({ data: { userId: owner.id, organizationId: org.id, role: "OWNER" } })
    await prisma.membership.create({ data: { userId: tele.id, organizationId: org.id, role: "TELECALLER" } })
    const sender = await prisma.campaignSender.create({ data: { organizationId: org.id, name: "Acme", email: "sales@acme.test", verifiedAt: new Date() } })
    const graph = { nodes: [n("t", "trigger.leads"), n("e1", "action.email", { senderId: sender.id, subject: "Hi", clickMode: "main", mainLink: LINK, links: [LINK], html: `<a href="${LINK}">Book</a>`, text: "Hi", design: { mode: "HTML", blocks: [], simpleText: "", customHtml: "<p>Hi there</p>" } }), n("end", "action.end")],
      edges: [{ id: "a", source: "t", target: "e1", sourceHandle: "default" }, { id: "b", source: "e1", target: "end", sourceHandle: "default" }] } as JourneyGraph
    const mk = async (name: string) => { const j = await prisma.journey.create({ data: { organizationId: org.id, name, status: "ACTIVE" } }); const v = await prisma.journeyVersion.create({ data: { journeyId: j.id, version: 1, graph: graph as unknown as Prisma.InputJsonValue } }); return { id: j.id, v: v.id } }
    ctx = { orgId: org.id, otherOrgId: other.id, userId: owner.id, telecallerId: tele.id, senderId: sender.id, j1: await mk("One"), j2: await mk("Two"), graph }
    auth.mockResolvedValue({ user: { id: owner.id }, organization: { id: org.id, timezone: "UTC" }, membership: { role: "OWNER" } } as never)
  }, 60_000)

  it("defers instead of failing when the daily limit or the per-lead gap is hit", async () => {
    process.env.JOURNEY_DAILY_EMAIL_LIMIT = "1"
    const a = await enroll(ctx.j1, (await lead()).id), b = await enroll(ctx.j1, (await lead()).id)
    await runDueEnrollments(200)
    expect(send).toHaveBeenCalledTimes(1)
    const states = [await reload(a.id), await reload(b.id)]
    const deferred = states.find((s) => s.status === "ACTIVE")!
    expect(states.filter((s) => s.status === "COMPLETED")).toHaveLength(1)
    expect(deferred.nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 20 * 60_000)
    expect(deferred.attempts).toBe(0)
    expect(deferred.lastError).toBeNull()
    // The same address in another journey within 6 hours is deferred too.
    delete process.env.JOURNEY_DAILY_EMAIL_LIMIT
    const shared = await lead(`shared-${Date.now()}@example.test`)
    const first = await enroll(ctx.j1, shared.id)
    await prisma.journeyEnrollment.update({ where: { id: deferred.id }, data: { status: "EXITED", nextRunAt: null } })
    send.mockClear()
    await runDueEnrollments(200)
    expect((await reload(first.id)).status).toBe("COMPLETED")
    const second = await enroll(ctx.j2, shared.id)
    send.mockClear()
    await runDueEnrollments(200)
    expect(send).not.toHaveBeenCalled()
    const wait = await reload(second.id)
    expect(wait.status).toBe("ACTIVE")
    expect(wait.nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 50 * 60_000)
  }, 180_000)

  it("treats a permanent rejection as a bounce: suppresses the address and stops, without retrying", async () => {
    const bad = await lead(`bounce-${Date.now()}@example.test`)
    const enrollment = await enroll(ctx.j1, bad.id)
    send.mockResolvedValueOnce({ ok: false, reason: "send_failed", message: "550 5.1.1 User unknown", permanent: true })
    await runDueEnrollments(200)
    expect(send).toHaveBeenCalledTimes(1)
    const done = await reload(enrollment.id)
    expect(done.status).toBe("EXITED")
    expect(done.exitReason).toBe("bounced")
    expect(await prisma.campaignSuppression.count({ where: { organizationId: ctx.orgId, emailNormalized: bad.email!.toLowerCase(), reason: "BOUNCED" } })).toBe(1)
    expect(await prisma.journeyMessageEvent.count({ where: { type: "BOUNCED", message: { enrollmentId: enrollment.id } } })).toBe(1)
    // The bounced address is excluded from every other journey from now on.
    const again = await enroll(ctx.j2, bad.id)
    send.mockClear()
    await runDueEnrollments(200)
    expect(send).not.toHaveBeenCalled()
    expect((await reload(again.id)).exitReason).toBe("unsubscribed")
  }, 120_000)

  it("accepts provider bounce and complaint webhooks only with the secret, for messages we sent", async () => {
    expect((await post({ type: "bounce", messageId: "x@y" }, null)).status).toBe(401)
    expect((await post({ type: "bounce", messageId: "x@y" }, "wrong-secret-0123456789")).status).toBe(401)
    delete process.env.BOUNCE_WEBHOOK_SECRET
    expect((await post({ type: "bounce", messageId: "x@y" })).status).toBe(401)   // not configured = closed
    process.env.BOUNCE_WEBHOOK_SECRET = SECRET
    expect((await post("not json")).status).toBe(400)
    expect((await post({ type: "explode", messageId: "abc" })).status).toBe(400)

    const target = await lead(`late-bounce-${Date.now()}@example.test`), other = await lead(`late-complaint-${Date.now()}@example.test`)
    const waiting = await enroll(ctx.j1, target.id), complaining = await enroll(ctx.j1, other.id)
    send.mockResolvedValueOnce({ ok: true, messageId: "<abc123@provider.test>" }).mockResolvedValueOnce({ ok: true, messageId: "<def456@provider.test>" })
    await runDueEnrollments(200)
    // Both emails were accepted, then the provider reports back later.
    await prisma.journeyEnrollment.updateMany({ where: { id: { in: [waiting.id, complaining.id] } }, data: { status: "WAITING", completedAt: null } })
    const unknown = await (await post({ type: "bounce", messageId: "<nope@provider.test>" })).json()
    expect(unknown).toMatchObject({ ok: true, matched: 0 })
    const res = await (await post({ events: [{ type: "bounce", messageId: "abc123@provider.test", reason: "mailbox gone" }, { type: "complaint", messageId: "<def456@provider.test>" }] })).json()
    expect(res).toMatchObject({ ok: true, received: 2, matched: 2 })
    expect((await reload(waiting.id)).exitReason).toBe("bounced")
    expect((await reload(complaining.id)).exitReason).toBe("complained")
    expect((await prisma.campaignSuppression.findFirstOrThrow({ where: { organizationId: ctx.orgId, emailNormalized: target.email!.toLowerCase() } })).reason).toBe("BOUNCED")
    expect((await prisma.campaignSuppression.findFirstOrThrow({ where: { organizationId: ctx.orgId, emailNormalized: other.email!.toLowerCase() } })).reason).toBe("COMPLAINED")
    await post({ type: "bounce", messageId: "abc123@provider.test" })    // replay is harmless
    expect(await prisma.journeyMessageEvent.count({ where: { type: "BOUNCED", message: { providerId: "<abc123@provider.test>" } } })).toBe(1)

    // Campaign emails are covered too.
    const campaign = await prisma.campaign.create({ data: { organizationId: ctx.orgId, channel: "EMAIL", name: "C", email: { create: {} } } })
    const recipient = await prisma.campaignRecipient.create({ data: { campaignId: campaign.id, email: "camp@example.test", emailNormalized: "camp@example.test", status: "SENT", providerId: "<camp1@provider.test>" } })
    expect((await (await post({ type: "bounce", messageId: "camp1@provider.test" })).json()).matched).toBe(1)
    expect((await prisma.campaignRecipient.findUniqueOrThrow({ where: { id: recipient.id } })).status).toBe("BOUNCED")
    expect(await prisma.campaignSuppression.count({ where: { organizationId: ctx.orgId, emailNormalized: "camp@example.test" } })).toBe(1)
  }, 180_000)

  it("lists flagged leads and clears the flag once a person assigns a telecaller", async () => {
    const flagged = await lead(), plain = await lead()
    await prisma.lead.update({ where: { id: flagged.id }, data: { needsFollowUpAt: new Date() } })
    const only = await listLeadsPage({ organizationId: ctx.orgId, timeZone: "UTC", filters: { followUp: true }, page: 1 })
    expect(only.leads.map((l) => l.id)).toEqual([flagged.id])
    expect((await listLeadsPage({ organizationId: ctx.orgId, timeZone: "UTC", filters: {}, page: 1 })).total).toBeGreaterThan(1)
    expect(plain.id).toBeTruthy()
    expect(await bulkAssignLeads([flagged.id], ctx.telecallerId)).toEqual({ ok: true, data: { assigned: 1 } })
    const after = await prisma.lead.findUniqueOrThrow({ where: { id: flagged.id } })
    expect(after.needsFollowUpAt).toBeNull()
    expect(after.assignedToId).toBe(ctx.telecallerId)
    expect((await listLeadsPage({ organizationId: ctx.orgId, timeZone: "UTC", filters: { followUp: true }, page: 1 })).total).toBe(0)
  }, 60_000)
})
