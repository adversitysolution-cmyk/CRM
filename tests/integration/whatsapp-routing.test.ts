import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { numberFor } from "@/lib/whatsapp/routing-service"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards. Nothing is sent to Meta.
let organizationId = ""
let userId = ""
let campaignId = ""
let supportId = ""
let backupId = ""
const PHONE = "+919800000123"
const stamp = Date.now()

const account = (suffix: string, role: "CAMPAIGNS" | "SUPPORT" | "BOTH" | "BACKUP", age: number) =>
  prisma.whatsAppAccount.create({ data: { organizationId, wabaId: `waba-${stamp}`, phoneNumberId: `pn-${suffix}-${stamp}`, displayPhone: `+9190000${suffix}`, role, status: "CONNECTED", connectedAt: new Date(Date.now() - age) } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id
  organizationId = organization.id
  campaignId = (await account("11111", "CAMPAIGNS", 3000)).id
  supportId = (await account("22222", "SUPPORT", 2000)).id
  backupId = (await account("33333", "BACKUP", 1000)).id
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 60_000)

describe("routing numbers by role against a real workspace", () => {
  it("sends campaigns from the campaign number and chats from the support number", async () => {
    expect((await numberFor(organizationId, "CAMPAIGN"))?.id).toBe(campaignId)
    expect((await numberFor(organizationId, "SUPPORT", { phone: PHONE }))?.id).toBe(supportId)
  }, 90_000)

  it("replies from the number the customer wrote to, but only within the 24 hours", async () => {
    const message = (createdAt: Date, wa: string) => prisma.whatsAppMessage.create({ data: { organizationId, accountId: campaignId, contactPhone: PHONE, direction: "INBOUND", kind: "TEXT", body: "hi", waMessageId: `wamid-${wa}-${stamp}`, status: "RECEIVED", createdAt } })
    const old = await message(new Date(Date.now() - 30 * 3_600_000), "old")
    expect((await numberFor(organizationId, "SUPPORT", { phone: PHONE }))?.id).toBe(supportId)
    await prisma.whatsAppMessage.delete({ where: { id: old.id } })
    await message(new Date(Date.now() - 3_600_000), "fresh")
    expect((await numberFor(organizationId, "SUPPORT", { phone: PHONE }))?.id).toBe(campaignId)
    expect((await numberFor(organizationId, "SUPPORT", { phone: "+919800000999" }))?.id).toBe(supportId)
  }, 90_000)

  it("moves to the backup when the role's number stops being able to send, and to nothing when all stop", async () => {
    await prisma.whatsAppAccount.update({ where: { id: campaignId }, data: { status: "PAUSED" } })
    expect((await numberFor(organizationId, "CAMPAIGN"))?.id).toBe(backupId)
    await prisma.whatsAppAccount.updateMany({ where: { organizationId }, data: { checkOk: false } })
    expect(await numberFor(organizationId, "CAMPAIGN")).toBeNull()
  }, 90_000)
})
