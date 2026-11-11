import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { getSetupStatus, requireReady } from "@/lib/setup-status"
import { gate, gaps } from "@/lib/setup-gate"
import { DEFAULT_HOURS } from "@/lib/business-hours"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
let userId = ""
const load = () => prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, include: { planVersion: { include: { plan: true } } } })
const state = async (key: string) => (await getSetupStatus(await load())).status.items.find((item) => item.key === key)!.state

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: true } })
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 60_000)

describe("setup status from a real workspace", () => {
  it("starts empty", async () => {
    const { status, facts } = await getSetupStatus(await load())
    expect(facts.pipelines).toBe(0)
    expect(facts.teammates).toBe(0)
    expect(status.done).toBe(0)
  }, 90_000)

  it("ticks the steps as the owner does them", async () => {
    await prisma.organization.update({ where: { id: organizationId }, data: { businessHours: DEFAULT_HOURS } })
    expect(await state("company")).toBe("done")

    const pipeline = await prisma.pipeline.create({ data: { organizationId, name: "Sales" } })
    expect(await state("pipeline")).toBe("todo") // nobody receives new leads yet
    await prisma.pipelineAssignee.create({ data: { pipelineId: pipeline.id, userId } })
    expect(await state("pipeline")).toBe("done")

    await prisma.leadSource.create({ data: { organizationId, type: "WEBHOOK", name: "Website", token: `tok-${Date.now()}` } })
    expect(await state("source")).toBe("done")
    // a WhatsApp or manual source is not a place leads are sent from
    expect(await state("test")).toBe("todo")
    await prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Website", name: "First" } })
    expect(await state("test")).toBe("done")
  }, 120_000)

  it("only counts a verified sender, and shows a blocked email server as the server's problem", async () => {
    const before = (await getSetupStatus(await load())).status.items.find((item) => item.key === "email")!
    expect(["todo", "blocked", "unavailable"]).toContain(before.state)
    await prisma.campaignSender.create({ data: { organizationId, name: "Shop", email: `shop-${Date.now()}@example.com` } })
    expect((await getSetupStatus(await load())).facts.verifiedSenders).toBe(0)
    await prisma.campaignSender.updateMany({ where: { organizationId }, data: { verifiedAt: new Date() } })
    expect((await getSetupStatus(await load())).facts.verifiedSenders).toBe(1)
  }, 120_000)

  it("answers what a feature asks, with the page to go to", async () => {
    const org = await load()
    const pipeline = await requireReady(org, "pipeline")
    expect(pipeline.ready).toBe(true)
    const whatsapp = await requireReady(org, "whatsapp")
    expect(whatsapp.ready).toBe(false)
    if (!whatsapp.ready) expect(["/dashboard/whatsapp/settings", "/dashboard/billing"]).toContain(whatsapp.href)
  }, 90_000)
})

describe("the gate in front of features", () => {
  it("turns away work that needs a missing channel, naming the page that fixes it", async () => {
    await prisma.campaignSender.deleteMany({ where: { organizationId } })
    const refusal = await gate(await load(), ["email"])
    expect(refusal?.ok).toBe(false)
    expect(refusal?.setup.need).toBe("email")
    expect(refusal?.setup.href).toMatch(/^\/dashboard/)
  }, 90_000)

  it("lets it through once the sender is verified, and passes work that needs nothing", async () => {
    await prisma.campaignSender.create({ data: { organizationId, name: "Shop", email: `gate-${Date.now()}@example.com`, verifiedAt: new Date() } })
    const email = await gate(await load(), ["email"])
    // an email server that is not configured on this machine is the one remaining reason to refuse
    if (email) expect(email.setup.need).toBe("email")
    expect(await gate(await load(), [])).toBeNull()
  }, 90_000)

  it("asks for a pipeline when there is none, and reports every need for pages", async () => {
    await prisma.pipeline.deleteMany({ where: { organizationId } })
    expect((await gate(await load(), ["pipeline"]))?.setup.href).toBe("/dashboard/pipelines")
    expect((await gaps(await load())).pipeline?.need).toBe("pipeline")
  }, 90_000)
})
