import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { prisma } from "@/lib/db"
import { defaultLeadFormDefinition } from "@/lib/lead-form-definition"
import { POST as submitForm } from "@/app/api/forms/[formId]/submit/route"
import { processWebhook } from "@/lib/whatsapp/process"
import { assignNumber, numberFor, swapWithSpare } from "@/lib/whatsapp/routing-service"
import { roleProblems, type NumberRole } from "@/lib/whatsapp/routing"
import { loadLeadChat } from "@/lib/whatsapp/lead-chat"
import { ensureStaffCodes } from "@/lib/staff-link"
import { handOverMember } from "@/lib/member-handover"
import { entitlementsOf } from "@/lib/plan-service"
import { hashPassword } from "@/lib/password"
import { createOrg } from "../helpers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

/**
 * The whole story of a store with three telecallers, one campaign number and a spare, from the first walk-in to somebody leaving.
 * It uses the real code paths end to end. Nothing is sent to Meta: the "we are closed" and support-link replies are off.
 */
const stamp = Date.now()
let organizationId = ""
let ownerId = ""
let formId = ""
const people: Record<"priya" | "ravi" | "arjun", string> = { priya: "", ravi: "", arjun: "" }
const accounts: Record<"campaign" | "priya" | "ravi" | "shared" | "spare", string> = { campaign: "", priya: "", ravi: "", shared: "", spare: "" }
const pn = (key: string) => `pn-j-${key}-${stamp}`
const userIds: string[] = []

const make = (key: string, role: NumberRole, extra: Record<string, unknown> = {}) => prisma.whatsAppAccount.create({ data: { organizationId, wabaId: `waba-j-${stamp}`, phoneNumberId: pn(key), displayPhone: `+9194${String(stamp).slice(-6)}${key.length}${key.charCodeAt(0) % 10}`, role: role as never, ...extra } })
const worker = async (name: string) => {
  const user = await prisma.user.create({ data: { email: `${name}-j-${stamp}@example.com`, name, passwordHash: await hashPassword("a-very-long-test-password") } })
  await prisma.membership.create({ data: { userId: user.id, organizationId, role: "TELECALLER" } })
  userIds.push(user.id)
  return user.id
}
const inbound = (key: string, from: string, id: string) => processWebhook({ object: "whatsapp_business_account", entry: [{ id: `waba-j-${stamp}`, changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "919400000000", phone_number_id: pn(key) }, contacts: [{ profile: { name: "Customer" }, wa_id: from.replace("+", "") }], messages: [{ from: from.replace("+", ""), id: `${id}.${stamp}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Hello" } }] } }] }] })
const chat = async (leadId: string) => {
  const organization = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, include: { planVersion: { include: { plan: true } } } })
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId }, include: { pipelineStage: true } })
  return loadLeadChat({ organization, entitlements: entitlementsOf(organization), lead })
}
const leadByPhone = (digits: string) => prisma.lead.findFirstOrThrow({ where: { organizationId, phone: { contains: digits } } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  ownerId = user.id
  organizationId = organization.id
  userIds.push(ownerId)
  await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: false, afterHoursReplyEnabled: false } })
  for (const name of ["priya", "ravi", "arjun"] as const) people[name] = await worker(name)
  accounts.campaign = (await make("campaign", "CAMPAIGNS", { pointToSupport: false })).id
  accounts.shared = (await make("shared", "SUPPORT")).id
  accounts.priya = (await make("priya", "BOTH")).id
  accounts.ravi = (await make("ravi", "BOTH")).id
  accounts.spare = (await make("spare", "BACKUP")).id
  const source = await prisma.leadSource.create({ data: { organizationId, type: "FORM", name: "Store form", token: `tok-j-${stamp}` } })
  formId = (await prisma.leadForm.create({ data: { organizationId, sourceId: source.id, name: "Store form", kind: "LEAD_CAPTURE", status: "PUBLISHED", definition: defaultLeadFormDefinition("LEAD_CAPTURE", "Store") } })).id
  await ensureStaffCodes(organizationId)
}, 150_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 90_000)

describe("a store with three telecallers", () => {
  it("1. the owner gives two telecallers their own numbers and records every SIM", async () => {
    expect(await assignNumber(organizationId, people.priya, { accountId: accounts.priya, callNumber: "+919800011111" })).toEqual({ ok: true })
    expect(await assignNumber(organizationId, people.ravi, { accountId: accounts.ravi, callNumber: "+919800022222" })).toEqual({ ok: true })
    expect(await assignNumber(organizationId, people.arjun, { accountId: null, callNumber: "+919800033333" })).toEqual({ ok: true })
    const rows = await prisma.whatsAppAccount.findMany({ where: { organizationId }, select: { id: true, role: true, status: true, checkOk: true, assignedToId: true } })
    expect(roleProblems(rows.map((row) => ({ ...row, role: row.role as NumberRole })))).toEqual([])
  }, 120_000)

  it("2. campaigns use the campaign number; each telecaller chats from their own; Arjun uses the shared one", async () => {
    expect((await numberFor(organizationId, "CAMPAIGN"))?.id).toBe(accounts.campaign)
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000001", userId: people.priya }))?.id).toBe(accounts.priya)
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000001", userId: people.ravi }))?.id).toBe(accounts.ravi)
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000001", userId: people.arjun }))?.id).toBe(accounts.shared)
  }, 120_000)

  it("3. a walk-in customer who uses Priya's link becomes Priya's lead", async () => {
    const code = (await prisma.membership.findFirstOrThrow({ where: { organizationId, userId: people.priya } })).staffCode!
    const response = await submitForm(new Request(`http://localhost:3000/api/forms/${formId}/submit`, { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ answers: { name: "Walk In", email: `walkin-${stamp}@example.com`, phone: "+91 97000 11111", privacyAccepted: true }, ref: code }) }), { params: Promise.resolve({ formId }) })
    expect(response.status).toBe(201)
    expect((await leadByPhone("9700011111")).assignedToId).toBe(people.priya)
  }, 120_000)

  it("4. a customer who writes to Ravi's number becomes Ravi's lead, and the reply leaves from that number whoever opens the chat", async () => {
    expect((await inbound("ravi", "+919700022222", "wamid.R1")).messages).toBe(1)
    const lead = await leadByPhone("9700022222")
    expect(lead.assignedToId).toBe(people.ravi)
    const view = await chat(lead.id)
    expect(view.accountId).toBe(accounts.ravi)
    expect(view.state.mode).toBe("text")
    // Even if the lead is later moved to Arjun, free-text replies must still leave from the number the customer wrote to.
    await prisma.lead.update({ where: { id: lead.id }, data: { assignedToId: people.arjun } })
    expect((await chat(lead.id)).accountId).toBe(accounts.ravi)
  }, 120_000)

  it("5. with call-first on, the walk-in cannot be messaged until a call reaches them", async () => {
    await prisma.organization.update({ where: { id: organizationId }, data: { callBeforeWhatsApp: true } })
    const lead = await leadByPhone("9700011111")
    expect((await chat(lead.id)).state.mode).toBe("off")
    await prisma.callLog.create({ data: { leadId: lead.id, organizationId, calledById: people.priya, outcome: "NOT_ANSWERED", stageAfter: "FOLLOW_UP", noFollowUpReason: "test" } })
    expect((await chat(lead.id)).state.mode).toBe("off")
    await prisma.callLog.create({ data: { leadId: lead.id, organizationId, calledById: people.priya, outcome: "CONNECTED", stageAfter: "FOLLOW_UP", noFollowUpReason: "test" } })
    const view = await chat(lead.id)
    expect(view.state.mode).toBe("template")
    expect(view.accountId).toBe(accounts.priya)
  }, 120_000)

  it("6. Priya's number has a problem and the spare takes over her job", async () => {
    await prisma.whatsAppAccount.update({ where: { id: accounts.priya }, data: { status: "PAUSED" } })
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000009", userId: people.priya }))?.id).toBe(accounts.shared)
    await prisma.whatsAppAccount.update({ where: { id: accounts.priya }, data: { status: "CONNECTED" } })
    expect(await swapWithSpare(organizationId, accounts.priya)).toEqual({ ok: true })
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919700000009", userId: people.priya }))?.id).toBe(accounts.spare)
  }, 120_000)

  it("7. Priya leaves: her open leads and her number go to Arjun, her closed work stays hers, and she can no longer sign in", async () => {
    const before = await prisma.lead.count({ where: { organizationId, assignedToId: people.priya } })
    expect(before).toBeGreaterThan(0)
    const result = await handOverMember({ organizationId, fromUserId: people.priya, actorId: ownerId, leads: { mode: "PERSON", toUserId: people.arjun }, numberToUserId: people.arjun, deactivate: true })
    expect(result).toMatchObject({ ok: true, numberMoved: true })
    expect(await prisma.lead.count({ where: { organizationId, assignedToId: people.priya } })).toBe(0)
    const walkIn = await leadByPhone("9700011111")
    expect(walkIn.assignedToId).toBe(people.arjun)
    expect((await chat(walkIn.id)).accountId).toBe(accounts.spare)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: people.priya } })).active).toBe(false)
    expect(await prisma.whatsAppAccount.count({ where: { organizationId, assignedToId: people.arjun } })).toBe(1)
  }, 150_000)
})
