import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { ensureStaffCodes, findStaffByRef } from "@/lib/staff-link"
import { handOverMember, previewHandover } from "@/lib/member-handover"
import { hashPassword } from "@/lib/password"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards. Nothing is sent to Meta.
const stamp = Date.now()
let organizationId = ""
let ownerId = ""
let priya = ""
let ravi = ""
let arjun = ""
let numberId = ""
let stageWon = ""
let stageOpen = ""
const ids: string[] = []

const worker = async (name: string, role: "TELECALLER" | "MEMBER" = "TELECALLER") => {
  const user = await prisma.user.create({ data: { email: `${name}-${stamp}@example.com`, name, passwordHash: await hashPassword("a-very-long-test-password") } })
  await prisma.membership.create({ data: { userId: user.id, organizationId, role } })
  ids.push(user.id)
  return user.id
}
const lead = (name: string, assignedToId: string | null, stageId: string) => prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Website", name, assignedToId, assignedAt: assignedToId ? new Date() : null, stageId } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  ownerId = user.id
  organizationId = organization.id
  priya = await worker("Priya")
  ravi = await worker("Ravi")
  arjun = await worker("Arjun")
  const pipeline = await prisma.pipeline.create({ data: { organizationId, name: "Sales" } })
  stageOpen = (await prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "New", position: 0, isEntryStage: true } })).id
  stageWon = (await prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "Won", position: 1, isWonStage: true } })).id
  numberId = (await prisma.whatsAppAccount.create({ data: { organizationId, wabaId: `waba-h-${stamp}`, phoneNumberId: `pn-h-${stamp}`, displayPhone: "+919555500000", role: "SUPPORT", assignedToId: priya } })).id
  await prisma.membership.updateMany({ where: { userId: priya, organizationId }, data: { callNumber: "+919800011111" } })
  for (let i = 0; i < 4; i++) await lead(`Open ${i}`, priya, stageOpen)
  await lead("Closed sale", priya, stageWon)
}, 120_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: [ownerId, ...ids] } } })
}, 60_000)

describe("staff codes for walk-in links", () => {
  it("gives each worker a unique code, once, and resolves it back to the person", async () => {
    await ensureStaffCodes(organizationId)
    await ensureStaffCodes(organizationId)
    const rows = await prisma.membership.findMany({ where: { organizationId, role: "TELECALLER" }, select: { staffCode: true, userId: true } })
    expect(new Set(rows.map((row) => row.staffCode)).size).toBe(3)
    const priyaCode = rows.find((row) => row.userId === priya)!.staffCode!
    expect(priyaCode).toMatch(/^PRIYA\d\d$/)
    expect((await findStaffByRef(organizationId, priyaCode.toLowerCase()))?.userId).toBe(priya)
    expect((await findStaffByRef(organizationId, ` ${priyaCode.slice(0, 5)}-${priyaCode.slice(5)} `))?.userId).toBe(priya)
  }, 90_000)

  it("does not resolve nonsense, another company's code, the owner, or a switched-off person", async () => {
    expect(await findStaffByRef(organizationId, "NOPE99")).toBeNull()
    expect(await findStaffByRef(organizationId, "<x>")).toBeNull()
    const code = (await prisma.membership.findFirstOrThrow({ where: { organizationId, userId: arjun } })).staffCode!
    const other = await createOrg()
    expect(await findStaffByRef(other.organization.id, code)).toBeNull()
    await prisma.organization.deleteMany({ where: { id: other.organization.id } })
    await prisma.user.deleteMany({ where: { id: other.user.id } })
    await prisma.user.update({ where: { id: arjun }, data: { active: false } })
    expect(await findStaffByRef(organizationId, code)).toBeNull()
    await prisma.user.update({ where: { id: arjun }, data: { active: true } })
  }, 90_000)
})

describe("handing over a leaver's work", () => {
  it("previews what would move", async () => {
    const preview = await previewHandover(organizationId, priya)
    expect(preview).toMatchObject({ name: "Priya", openLeads: 4, closedLeads: 1, sim: "+919800011111", active: true })
    expect(preview?.number?.display).toBe("+919555500000")
  }, 90_000)

  it("refuses nonsense choices", async () => {
    const base = { organizationId, fromUserId: priya, actorId: ownerId, numberToUserId: null, deactivate: false }
    expect((await handOverMember({ ...base, leads: { mode: "PERSON", toUserId: priya } })).ok).toBe(false)
    expect((await handOverMember({ ...base, leads: { mode: "PERSON", toUserId: ownerId } })).ok).toBe(false)
    expect((await handOverMember({ ...base, leads: { mode: "POOL" }, numberToUserId: priya })).ok).toBe(false)
    expect((await handOverMember({ ...base, fromUserId: ownerId, leads: { mode: "POOL" } })).ok).toBe(false)
    expect((await prisma.lead.count({ where: { organizationId, assignedToId: priya } }))).toBe(5)
  }, 90_000)

  it("moves open leads, passes the number on, switches the person off, and keeps the closed sale in their name", async () => {
    const result = await handOverMember({ organizationId, fromUserId: priya, actorId: ownerId, leads: { mode: "PERSON", toUserId: ravi }, numberToUserId: ravi, deactivate: true })
    expect(result).toMatchObject({ ok: true, moved: 4, numberMoved: true })
    expect(await prisma.lead.count({ where: { organizationId, assignedToId: ravi } })).toBe(4)
    const closed = await prisma.lead.findFirstOrThrow({ where: { organizationId, name: "Closed sale" } })
    expect(closed.assignedToId).toBe(priya)
    const account = await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: numberId } })
    expect(account.assignedToId).toBe(ravi)
    const gone = await prisma.membership.findFirstOrThrow({ where: { organizationId, userId: priya }, include: { user: true } })
    expect(gone.user.active).toBe(false)
    expect(gone.callNumber).toBeNull()
    expect(await prisma.leadEvent.count({ where: { organizationId, type: "REASSIGNED", ownerId: ravi } })).toBe(4)
    expect(await prisma.notification.count({ where: { recipientId: ravi, type: "LEAD_ASSIGNED" } })).toBeGreaterThan(0)
  }, 120_000)

  it("shares leads out evenly when asked, leaves them unowned when nobody can take them, and frees an unwanted number", async () => {
    for (let i = 0; i < 4; i++) await lead(`Spread ${i}`, ravi, stageOpen)
    const spread = await handOverMember({ organizationId, fromUserId: ravi, actorId: ownerId, leads: { mode: "SPREAD" }, numberToUserId: null, deactivate: false })
    expect(spread.ok).toBe(true)
    if (spread.ok) expect(spread.perPerson.every((person) => person.userId === arjun)).toBe(true)
    expect(await prisma.lead.count({ where: { organizationId, assignedToId: ravi, stage: { notIn: [] }, pipelineStage: { isWonStage: false } } })).toBe(0)
    expect((await prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: numberId } })).assignedToId).toBeNull()
    const pool = await handOverMember({ organizationId, fromUserId: arjun, actorId: ownerId, leads: { mode: "POOL" }, numberToUserId: null, deactivate: false })
    expect(pool.ok).toBe(true)
    expect(await prisma.lead.count({ where: { organizationId, assignedToId: null, pipelineStage: { isWonStage: false } } })).toBeGreaterThan(0)
    expect(await prisma.leadEvent.count({ where: { organizationId, type: "UNOWNED" } })).toBeGreaterThan(0)
  }, 180_000)
})
