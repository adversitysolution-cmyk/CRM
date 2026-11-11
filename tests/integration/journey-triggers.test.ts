import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/mailer", () => ({ sendMail: vi.fn(), emailSendingConfigured: () => true }))
vi.mock("@/lib/auth", () => ({ requireOrg: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { sendMail } from "@/lib/mailer"
import { ingestLeads } from "@/lib/ingest"
import { runDueEnrollments } from "@/lib/journeys/engine"
import { fireJourneyTriggers } from "@/lib/journeys/triggers"
import { dispatchStageEntryAutomations } from "@/lib/automation-dispatch"
import { launchJourney } from "@/actions/journey-launch"
import type { JourneyGraph } from "@/lib/journeys/graph"

const marker = `journey-triggers-${Date.now()}`
const send = vi.mocked(sendMail)
const auth = vi.mocked(requireOrg)
const LINK = "https://example.com/book"
type Ctx = { orgId: string; otherOrgId: string; userId: string; senderId: string; src1: string; src2: string; formId: string; otherFormId: string; stageA: string; stageB: string; journeys: Record<string, string>; versions: Record<string, string> }
let ctx: Ctx
let n = 0

const node = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, config })
const mail = (senderId: string, subject: string, purpose?: string) => node(subject.replace(/\W/g, ""), "action.email", { senderId, subject, purpose, clickMode: "main", mainLink: LINK, links: [LINK], html: `<a href="${LINK}">x</a>`, text: "x", design: { mode: "HTML", blocks: [], simpleText: "", customHtml: "<p>Hello there</p>" } })
const e = (source: string, target: string, sourceHandle = "default") => ({ id: `${source}-${sourceHandle}-${target}`, source, target, sourceHandle })
async function lead(extra: Record<string, unknown> = {}, orgId = ctx.orgId) { n++; return prisma.lead.create({ data: { organizationId: orgId, sourceType: "WEBHOOK", sourceName: "Site", name: `Lead ${n}`, email: `t${n}-${Date.now()}@example.test`, ...extra } }) }
async function journey(key: string, graph: JourneyGraph, status: "ACTIVE" | "PAUSED" | "DRAFT" = "ACTIVE", orgId = ctx.orgId) {
  const j = await prisma.journey.create({ data: { organizationId: orgId, name: key, status, draftGraph: graph as unknown as Prisma.InputJsonValue } })
  if (status === "DRAFT") return j
  const v = await prisma.journeyVersion.create({ data: { journeyId: j.id, version: 1, graph: graph as unknown as Prisma.InputJsonValue } })
  await prisma.journey.update({ where: { id: j.id }, data: { activeVersionId: v.id } })
  ctx.journeys[key] = j.id; ctx.versions[key] = v.id
  return j
}
const enrolled = async (key: string) => (await prisma.journeyEnrollment.findMany({ where: { journeyId: ctx.journeys[key] }, select: { leadId: true } })).map((r) => r.leadId)
const reload = (id: string) => prisma.journeyEnrollment.findUniqueOrThrow({ where: { id } })
const as = (role = "OWNER", orgId = ctx.orgId) => auth.mockResolvedValue({ user: { id: ctx.userId }, organization: { id: orgId, timezone: "UTC", plan: "PRO", businessHours: null, autoAssignLeads: false }, membership: { role } } as never)

describe("journey triggers, conditions and replies", () => {
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { name: { startsWith: marker } } })
    await prisma.user.deleteMany({ where: { email: `${marker}@example.test` } })
  })
  beforeEach(() => { send.mockReset(); send.mockResolvedValue({ ok: true, messageId: "<m@x>" }); if (ctx) as() })

  it("sets up", async () => {
    const org = await prisma.organization.create({ data: { name: marker, companyType: "Software" } })
    const other = await prisma.organization.create({ data: { name: `${marker}-other`, companyType: "Software" } })
    const user = await prisma.user.create({ data: { email: `${marker}@example.test`, name: "Owner", passwordHash: "x" } })
    await prisma.membership.create({ data: { userId: user.id, organizationId: org.id, role: "OWNER" } })
    const sender = await prisma.campaignSender.create({ data: { organizationId: org.id, name: "Acme", email: "sales@acme.test", verifiedAt: new Date() } })
    const src1 = await prisma.leadSource.create({ data: { organizationId: org.id, type: "WEBHOOK", name: "Website", token: `${marker}-1` } })
    const src2 = await prisma.leadSource.create({ data: { organizationId: org.id, type: "WEBHOOK", name: "Ads", token: `${marker}-2` } })
    const formSource = await prisma.leadSource.create({ data: { organizationId: org.id, type: "FORM", name: "Contact form", token: `${marker}-3` } })
    const otherSource = await prisma.leadSource.create({ data: { organizationId: other.id, type: "FORM", name: "Foreign form", token: `${marker}-4` } })
    const form = await prisma.leadForm.create({ data: { organizationId: org.id, sourceId: formSource.id, name: "Contact", kind: "LEAD_CAPTURE", definition: {} } })
    const otherForm = await prisma.leadForm.create({ data: { organizationId: other.id, sourceId: otherSource.id, name: "Foreign", kind: "LEAD_CAPTURE", definition: {} } })
    const pipeline = await prisma.pipeline.create({ data: { organizationId: org.id, name: "Sales", isDefault: true } })
    const stageA = await prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "Qualified", position: 0, isEntryStage: true } })
    const stageB = await prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "Won", position: 1, isWonStage: true } })
    ctx = { orgId: org.id, otherOrgId: other.id, userId: user.id, senderId: sender.id, src1: src1.id, src2: src2.id, formId: form.id, otherFormId: otherForm.id, stageA: stageA.id, stageB: stageB.id, journeys: {}, versions: {} }
    const s = sender.id
    await journey("onlySite", { nodes: [node("t", "trigger.new_lead", { sourceIds: [src1.id] }), node("end", "action.end")], edges: [e("t", "end")] } as JourneyGraph)
    await journey("anySource", { nodes: [node("t", "trigger.new_lead", { sourceIds: [] }), node("end", "action.end")], edges: [e("t", "end")] } as JourneyGraph)
    await journey("paused", { nodes: [node("t", "trigger.new_lead", { sourceIds: [] }), node("end", "action.end")], edges: [e("t", "end")] } as JourneyGraph, "PAUSED")
    await journey("manual", { nodes: [node("t", "trigger.leads"), node("end", "action.end")], edges: [e("t", "end")] } as JourneyGraph)
    await journey("form", { nodes: [node("t", "trigger.form", { formId: form.id }), mail(s, "Thanks", "response"), mail(s, "Offer", "marketing"), node("end", "action.end")], edges: [e("t", "Thanks"), e("Thanks", "Offer"), e("Offer", "end")] } as JourneyGraph)
    await journey("stage", { nodes: [node("t", "trigger.stage", { stageId: stageB.id }), node("end", "action.end")], edges: [e("t", "end")] } as JourneyGraph)
    await journey("foreign", { nodes: [node("t", "trigger.new_lead", { sourceIds: [] }), node("end", "action.end")], edges: [e("t", "end")] } as JourneyGraph, "ACTIVE", other.id)
    as()
  }, 90_000)

  it("starts the right live journeys for new leads, by source, and never across workspaces", async () => {
    const result = await ingestLeads({ organizationId: ctx.orgId, source: { id: ctx.src1, organizationId: ctx.orgId, type: "WEBHOOK", name: "Website", pipelineId: null, defaultAssigneeId: null }, payload: { name: "Ann", email: `ann-${Date.now()}@example.test` } })
    expect(result.created).toBe(1)
    const annId = result.ids[0]
    expect(await enrolled("onlySite")).toEqual([annId])
    expect(await enrolled("anySource")).toEqual([annId])
    for (const none of ["paused", "manual", "form", "stage", "foreign"]) expect(await enrolled(none)).toEqual([])
    const second = await ingestLeads({ organizationId: ctx.orgId, source: { id: ctx.src2, organizationId: ctx.orgId, type: "WEBHOOK", name: "Ads", pipelineId: null, defaultAssigneeId: null }, payload: { name: "Bo", email: `bo-${Date.now()}@example.test` } })
    expect(await enrolled("onlySite")).toEqual([annId])
    expect((await enrolled("anySource")).sort()).toEqual([annId, second.ids[0]].sort())
  }, 120_000)

  it("starts form and stage journeys only for the right form and stage", async () => {
    const a = await lead(), b = await lead(), c = await lead()
    expect(await fireJourneyTriggers([{ type: "form", organizationId: ctx.orgId, leadId: a.id, formId: ctx.formId }])).toBe(1)
    expect(await fireJourneyTriggers([{ type: "form", organizationId: ctx.orgId, leadId: b.id, formId: ctx.otherFormId }])).toBe(0)
    expect(await enrolled("form")).toEqual([a.id])
    // Same event again: a lead enters a journey only once.
    expect(await fireJourneyTriggers([{ type: "form", organizationId: ctx.orgId, leadId: a.id, formId: ctx.formId }])).toBe(0)
    // Stage entry goes through the same hook the pipeline uses.
    await dispatchStageEntryAutomations({ organizationId: ctx.orgId, leadId: c.id, stageId: ctx.stageA, leadStageChangeId: "x1", actorId: ctx.userId })
    expect(await enrolled("stage")).toEqual([])
    await dispatchStageEntryAutomations({ organizationId: ctx.orgId, leadId: c.id, stageId: ctx.stageB, leadStageChangeId: "x2", actorId: ctx.userId })
    expect(await enrolled("stage")).toEqual([c.id])
  }, 120_000)

  it("sends a thank-you to a lead whose marketing consent is pending, but stops before marketing mail", async () => {
    const pending = await lead()
    await prisma.emailConsent.create({ data: { organizationId: ctx.orgId, emailNormalized: pending.email!.toLowerCase(), status: "PENDING" } })
    await fireJourneyTriggers([{ type: "form", organizationId: ctx.orgId, leadId: pending.id, formId: ctx.formId }])
    const enrollment = await prisma.journeyEnrollment.findFirstOrThrow({ where: { journeyId: ctx.journeys.form, leadId: pending.id } })
    await runDueEnrollments(200)
    // Earlier tests left other leads due in the same journey; look only at this one.
    const toPending = send.mock.calls.filter((c) => String((c[0].to as { address?: string }).address ?? c[0].to).toLowerCase() === pending.email!.toLowerCase())
    expect(toPending.map((c) => c[0].subject)).toEqual(["Thanks"])
    const done = await reload(enrollment.id)
    expect(done.status).toBe("EXITED")
    expect(done.exitReason).toBe("unsubscribed")

    // Someone who unsubscribed or bounced gets neither.
    const gone = await lead(), bounced = await lead()
    await prisma.emailConsent.create({ data: { organizationId: ctx.orgId, emailNormalized: gone.email!.toLowerCase(), status: "UNSUBSCRIBED" } })
    await prisma.campaignSuppression.create({ data: { organizationId: ctx.orgId, emailNormalized: bounced.email!.toLowerCase(), reason: "BOUNCED" } })
    await fireJourneyTriggers([{ type: "form", organizationId: ctx.orgId, leadId: gone.id, formId: ctx.formId }, { type: "form", organizationId: ctx.orgId, leadId: bounced.id, formId: ctx.formId }])
    send.mockClear()
    await runDueEnrollments(200)
    expect(send).not.toHaveBeenCalled()
  }, 180_000)

  it("branches Yes/No on lead data and records which way each lead went", async () => {
    const s = ctx.senderId
    const graph = { nodes: [node("t", "trigger.new_lead", { sourceIds: [ctx.src2] }), node("c", "rule.condition", { match: "all", rules: [{ field: "phone", op: "set" }, { field: "data", key: "budget", op: "equals", text: "high" }] }), mail(s, "Call you"), node("yesEnd", "action.end"), node("noEnd", "action.end")],
      edges: [e("t", "c"), e("c", "Callyou", "yes"), e("c", "noEnd", "no"), e("Callyou", "yesEnd")] } as JourneyGraph
    await journey("branch", graph)
    const yes = await lead({ phone: "+911111111111", data: { budget: "High" }, sourceId: ctx.src2 }), noPhone = await lead({ data: { budget: "High" }, sourceId: ctx.src2 }), lowBudget = await lead({ phone: "+912222222222", data: { budget: "low" }, sourceId: ctx.src2 })
    await fireJourneyTriggers([yes, noPhone, lowBudget].map((l) => ({ type: "new_lead" as const, organizationId: ctx.orgId, leadId: l.id, sourceId: ctx.src2, pipelineId: null })))
    send.mockClear()
    // Other live journeys also saw these leads; only look at this one.
    await runDueEnrollments(200)
    const byLead = Object.fromEntries((await prisma.journeyEnrollment.findMany({ where: { journeyId: ctx.journeys.branch }, include: { stepRuns: { where: { nodeId: "c" } } } })).map((x) => [x.leadId, { status: x.status, at: x.currentNodeId, outcome: x.stepRuns[0]?.outcome }]))
    expect(byLead[yes.id]).toEqual({ status: "COMPLETED", at: "yesEnd", outcome: "yes" })
    expect(byLead[noPhone.id]).toEqual({ status: "COMPLETED", at: "noEnd", outcome: "no" })
    expect(byLead[lowBudget.id]).toEqual({ status: "COMPLETED", at: "noEnd", outcome: "no" })
    expect(send.mock.calls.filter((c) => c[0].subject === "Call you")).toHaveLength(1)
  }, 240_000)

  it("lets an automatic journey go live with nobody in it, but refuses a manual one, and rejects foreign references", async () => {
    const s = ctx.senderId
    const auto = await journey("autoDraft", { nodes: [node("t", "trigger.new_lead", { sourceIds: [] }), mail(s, "Welcome"), node("end", "action.end")], edges: [e("t", "Welcome"), e("Welcome", "end")] } as JourneyGraph, "DRAFT")
    // The draft stores design only; launch compiles it.
    await prisma.journey.update({ where: { id: auto.id }, data: { draftGraph: { nodes: [node("t", "trigger.new_lead", { sourceIds: [] }), node("Welcome", "action.email", { senderId: s, subject: "Welcome", clickMode: "main", design: { mode: "DRAG_DROP", blocks: [{ id: "b", type: "button", label: "Go", url: LINK }], simpleText: "", customHtml: "" } }), node("end", "action.end")], edges: [e("t", "Welcome"), e("Welcome", "end")] } as Prisma.InputJsonValue } })
    expect(await launchJourney(auto.id, null)).toEqual({ ok: true, data: { enrolled: 0, skippedNoEmail: 0, alreadyEnrolled: 0 } })
    const live = await prisma.journey.findUniqueOrThrow({ where: { id: auto.id } })
    expect(live.status).toBe("ACTIVE")
    expect(await prisma.journeyEnrollment.count({ where: { journeyId: auto.id } })).toBe(0)

    const manual = await journey("manualDraft", { nodes: [node("t", "trigger.leads"), node("end", "action.end")], edges: [e("t", "end")] } as JourneyGraph, "DRAFT")
    expect(await launchJourney(manual.id, null)).toEqual({ ok: false, message: "Choose the leads to start with" })

    const foreign = await journey("foreignRef", { nodes: [node("t", "trigger.form", { formId: ctx.otherFormId }), node("end", "action.end")], edges: [e("t", "end")] } as JourneyGraph, "DRAFT")
    const refused = await launchJourney(foreign.id, null)
    expect(refused.ok).toBe(false)
    expect(!refused.ok && refused.message).toMatch(/form no longer exists/)
    expect((await prisma.journey.findUniqueOrThrow({ where: { id: foreign.id } })).status).toBe("DRAFT")
  }, 120_000)
})
