import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { entitlementsOf } from "@/lib/plan-service"
import { loadLeadChat } from "@/lib/whatsapp/lead-chat"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards. Nothing is sent to Meta.
const stamp = Date.now()
let organizationId = ""
let userId = ""
let leadId = ""

const chat = async () => {
  const organization = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, include: { planVersion: { include: { plan: true } } } })
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId }, include: { pipelineStage: true } })
  return loadLeadChat({ organization, entitlements: entitlementsOf(organization), lead })
}
const call = (outcome: "NOT_ANSWERED" | "CONNECTED") => prisma.callLog.create({ data: { leadId, organizationId, calledById: userId, outcome, stageAfter: "FOLLOW_UP", noFollowUpReason: "test" } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id
  organizationId = organization.id
  await prisma.whatsAppAccount.create({ data: { organizationId, wabaId: `waba-c-${stamp}`, phoneNumberId: `pn-c-${stamp}`, displayPhone: "+919444400000", isTest: true } })
  leadId = (await prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Website", name: "Asha", phone: "+919455500000", assignedToId: userId } })).id
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 60_000)

describe("the call-first rule on a real lead", () => {
  it("lets a template start the chat while the rule is off", async () => {
    expect((await chat()).state.mode).toBe("template")
  }, 90_000)

  it("holds the chat back once the rule is on, and an unanswered call does not count", async () => {
    await prisma.organization.update({ where: { id: organizationId }, data: { callBeforeWhatsApp: true } })
    expect((await chat()).state.mode).toBe("off")
    await call("NOT_ANSWERED")
    expect((await chat()).state.mode).toBe("off")
  }, 90_000)

  it("opens after a call that reached them, and a reply to someone who wrote first is never held back", async () => {
    await call("CONNECTED")
    expect((await chat()).state.mode).toBe("template")
    await prisma.callLog.deleteMany({ where: { leadId } })
    expect((await chat()).state.mode).toBe("off")
    await prisma.whatsAppContact.create({ data: { organizationId, phone: "+919455500000", lastInboundAt: new Date() } })
    expect((await chat()).state.mode).toBe("text")
  }, 90_000)
})
