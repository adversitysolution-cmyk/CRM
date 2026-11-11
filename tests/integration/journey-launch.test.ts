import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/auth", () => ({ requireOrg: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/mailer", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/mailer")>()), emailSendingConfigured: () => true }))

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { addLeadsToJourney, launchJourney, pauseJourney, publishJourneyChanges, resumeJourney } from "@/actions/journey-launch"

const marker = `journey-launch-${Date.now()}`
const auth = vi.mocked(requireOrg)
const LINK = "https://example.com/book"
type Ctx = { orgId: string; otherOrgId: string; userId: string; senderId: string; journeyId: string; leads: string[]; foreignLead: string }
let ctx: Ctx
const as = (role: string, orgId = ctx.orgId) => auth.mockResolvedValue({ user: { id: ctx.userId }, organization: { id: orgId, timezone: "UTC", plan: "PRO", businessHours: null, autoAssignLeads: false }, membership: { role } } as never)

const node = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, config })
const goodGraph = (senderId: string, subject = "Hello") => ({
  nodes: [
    node("t", "trigger.leads"),
    node("e1", "action.email", { senderId, subject, clickMode: "main", design: { mode: "DRAG_DROP", blocks: [{ id: "b", type: "button", label: "Book", url: LINK }], simpleText: "", customHtml: "" } }),
    node("w", "rule.wait_click", { amount: 2, unit: "days" }),
    node("f", "action.follow_up"), node("end", "action.end"), node("end2", "action.end"),
  ],
  edges: [
    { id: "a", source: "t", target: "e1", sourceHandle: "default" }, { id: "b", source: "e1", target: "w", sourceHandle: "default" },
    { id: "c", source: "w", target: "f", sourceHandle: "clicked" }, { id: "d", source: "w", target: "end", sourceHandle: "timeout" },
    { id: "e", source: "f", target: "end2", sourceHandle: "default" },
  ],
})
const manual = (ids: string[]) => ({ mode: "MANUAL", sourceIds: [], stages: [], leadIds: ids })
const mk = (orgId: string, name: string) => prisma.lead.create({ data: { organizationId: orgId, sourceType: "WEBHOOK", sourceName: "Website", name, email: `${name.replace(/\W/g, "").toLowerCase()}-${Date.now()}@example.test` } })

describe("journey launch actions", () => {
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { name: { startsWith: marker } } })
    await prisma.user.deleteMany({ where: { email: `${marker}@example.test` } })
  })
  beforeEach(() => { if (ctx) as("OWNER") })

  it("sets up", async () => {
    const org = await prisma.organization.create({ data: { name: marker, companyType: "Software" } })
    const other = await prisma.organization.create({ data: { name: `${marker}-other`, companyType: "Software" } })
    const user = await prisma.user.create({ data: { email: `${marker}@example.test`, name: "Owner", passwordHash: "x" } })
    const sender = await prisma.campaignSender.create({ data: { organizationId: org.id, name: "Acme", email: "sales@acme.test", verifiedAt: new Date() } })
    const journey = await prisma.journey.create({ data: { organizationId: org.id, name: "Launch test", draftGraph: goodGraph(sender.id) as Prisma.InputJsonValue } })
    const leads = [await mk(org.id, "Ann"), await mk(org.id, "Bob"), await mk(org.id, "Cy")]
    const foreign = await mk(other.id, "Foreign")
    ctx = { orgId: org.id, otherOrgId: other.id, userId: user.id, senderId: sender.id, journeyId: journey.id, leads: leads.map((l) => l.id), foreignLead: foreign.id }
    expect(ctx.leads).toHaveLength(3)
  }, 60_000)

  it("refuses non-admins, other workspaces, incomplete journeys and foreign leads without going live", async () => {
    as("TELECALLER")
    await expect(launchJourney(ctx.journeyId, manual([ctx.leads[0]]))).rejects.toThrow(/owners and admins/)
    as("OWNER", ctx.otherOrgId)
    expect(await launchJourney(ctx.journeyId, manual([ctx.foreignLead]))).toEqual({ ok: false, message: "Journey not found" })
    as("OWNER")
    expect(await launchJourney(ctx.journeyId, manual([ctx.foreignLead]))).toEqual({ ok: false, message: "A lead was not found" })
    // Incomplete: an email with no sender.
    const broken = goodGraph(ctx.senderId); (broken.nodes[1].config as Record<string, unknown>).senderId = undefined
    await prisma.journey.update({ where: { id: ctx.journeyId }, data: { draftGraph: broken as Prisma.InputJsonValue } })
    const refused = await launchJourney(ctx.journeyId, manual([ctx.leads[0]]))
    expect(refused.ok).toBe(false)
    // An unverified/other-workspace sender is rejected too.
    const otherSender = await prisma.campaignSender.create({ data: { organizationId: ctx.otherOrgId, name: "X", email: "x@acme.test", verifiedAt: new Date() } })
    await prisma.journey.update({ where: { id: ctx.journeyId }, data: { draftGraph: goodGraph(otherSender.id) as Prisma.InputJsonValue } })
    expect((await launchJourney(ctx.journeyId, manual([ctx.leads[0]]))).ok).toBe(false)
    const still = await prisma.journey.findUniqueOrThrow({ where: { id: ctx.journeyId } })
    expect(still.status).toBe("DRAFT")
    expect(await prisma.journeyVersion.count({ where: { journeyId: ctx.journeyId } })).toBe(0)
    expect(await prisma.journeyEnrollment.count({ where: { journeyId: ctx.journeyId } })).toBe(0)
  }, 60_000)

  it("launches: freezes a compiled version 1, goes live and enrolls the chosen leads once", async () => {
    await prisma.journey.update({ where: { id: ctx.journeyId }, data: { draftGraph: goodGraph(ctx.senderId) as Prisma.InputJsonValue } })
    const result = await launchJourney(ctx.journeyId, manual([ctx.leads[0], ctx.leads[1]]))
    expect(result).toEqual({ ok: true, data: { enrolled: 2, skippedNoEmail: 0, alreadyEnrolled: 0 } })
    const journey = await prisma.journey.findUniqueOrThrow({ where: { id: ctx.journeyId }, include: { activeVersion: true } })
    expect(journey.status).toBe("ACTIVE")
    expect(journey.activatedAt).not.toBeNull()
    expect(journey.activeVersion?.version).toBe(1)
    const email = (journey.activeVersion!.graph as { nodes: { id: string; config: Record<string, unknown> }[] }).nodes.find((n) => n.id === "e1")!.config
    expect(String(email.html)).toContain("Book")
    expect(email.links).toEqual([LINK])
    expect(email.mainLink).toBe(LINK)
    const enrollments = await prisma.journeyEnrollment.findMany({ where: { journeyId: ctx.journeyId } })
    expect(enrollments).toHaveLength(2)
    expect(enrollments.every((e) => e.versionId === journey.activeVersionId && e.currentNodeId === "t" && e.status === "ACTIVE")).toBe(true)
    // Launching twice is refused.
    expect((await launchJourney(ctx.journeyId, manual([ctx.leads[2]]))).ok).toBe(false)
  }, 60_000)

  it("pauses, resumes, adds leads without duplicating, and publishes a new version only for new leads", async () => {
    expect((await resumeJourney(ctx.journeyId)).ok).toBe(false)
    expect((await pauseJourney(ctx.journeyId)).ok).toBe(true)
    expect((await pauseJourney(ctx.journeyId)).ok).toBe(false)
    expect((await prisma.journey.findUniqueOrThrow({ where: { id: ctx.journeyId } })).status).toBe("PAUSED")
    // Adding while paused is allowed; duplicates are skipped.
    const added = await addLeadsToJourney(ctx.journeyId, manual([ctx.leads[1], ctx.leads[2]]))
    expect(added).toEqual({ ok: true, data: { enrolled: 1, skippedNoEmail: 0, alreadyEnrolled: 1 } })
    expect((await resumeJourney(ctx.journeyId)).ok).toBe(true)
    // Edit the draft, publish, and check pinning.
    await prisma.journey.update({ where: { id: ctx.journeyId }, data: { draftGraph: goodGraph(ctx.senderId, "Updated subject") as Prisma.InputJsonValue } })
    const published = await publishJourneyChanges(ctx.journeyId)
    expect(published).toEqual({ ok: true, data: { version: 2 } })
    const versions = await prisma.journeyVersion.findMany({ where: { journeyId: ctx.journeyId }, orderBy: { version: "asc" } })
    expect(versions.map((v) => v.version)).toEqual([1, 2])
    const fresh = await mk(ctx.orgId, "Dee")
    expect((await addLeadsToJourney(ctx.journeyId, manual([fresh.id]))).ok).toBe(true)
    const byLead = Object.fromEntries((await prisma.journeyEnrollment.findMany({ where: { journeyId: ctx.journeyId } })).map((e) => [e.leadId, e.versionId]))
    expect(byLead[ctx.leads[0]]).toBe(versions[0].id)
    expect(byLead[fresh.id]).toBe(versions[1].id)
    // A broken draft cannot be published.
    await prisma.journey.update({ where: { id: ctx.journeyId }, data: { draftGraph: { nodes: [], edges: [] } } })
    expect((await publishJourneyChanges(ctx.journeyId)).ok).toBe(false)
  }, 90_000)
})
