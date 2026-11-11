import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { forgetHealth, loadNumberHealth, marketingPaused } from "@/lib/whatsapp/health-service"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards. Nothing is sent to Meta.
let organizationId = ""
let userId = ""
let steady = ""
let troubled = ""
const stamp = Date.now()

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id
  organizationId = organization.id
  const make = (suffix: string, qualityRating: string, age: number) => prisma.whatsAppAccount.create({ data: { organizationId, wabaId: `waba-h-${stamp}`, phoneNumberId: `pn-h-${suffix}-${stamp}`, displayPhone: `+9191111${suffix}`, qualityRating, connectedAt: new Date(Date.now() - age) } })
  steady = (await make("11111", "GREEN", 2000)).id
  troubled = (await make("22222", "RED", 1000)).id
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 60_000)

describe("number health is kept for each number", () => {
  it("judges each number by its own quality", async () => {
    expect((await loadNumberHealth(organizationId, steady))?.level).toBe("good")
    expect((await loadNumberHealth(organizationId, troubled))?.level).toBe("protect")
  }, 90_000)

  it("holds offers back only on the number that is in trouble", async () => {
    forgetHealth(organizationId)
    expect(await marketingPaused(organizationId, steady)).toBe(false)
    expect(await marketingPaused(organizationId, troubled)).toBe(true)
  }, 90_000)

  it("forgets what it knew when told the situation changed", async () => {
    await prisma.whatsAppAccount.update({ where: { id: troubled }, data: { qualityRating: "GREEN" } })
    expect(await marketingPaused(organizationId, troubled)).toBe(true)
    forgetHealth(organizationId)
    expect(await marketingPaused(organizationId, troubled)).toBe(false)
  }, 90_000)
})

describe("switching to the spare number and removing a number", () => {
  let org2 = ""
  let user2 = ""
  let main = ""
  let spare = ""
  beforeAll(async () => {
    const { user, organization } = await createOrg()
    user2 = user.id
    org2 = organization.id
    const make = (suffix: string, role: "CAMPAIGNS" | "BACKUP", extra: { pointToSupport?: boolean } = {}) => prisma.whatsAppAccount.create({ data: { organizationId: org2, wabaId: `waba-s-${stamp}`, phoneNumberId: `pn-s-${suffix}-${stamp}`, displayPhone: `+9192222${suffix}`, role, ...extra } })
    main = (await make("11111", "CAMPAIGNS", { pointToSupport: true })).id
    spare = (await make("22222", "BACKUP")).id
  }, 90_000)
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: org2 } })
    await prisma.user.deleteMany({ where: { id: user2 } })
  }, 60_000)

  it("gives the spare the role and turns the old number into the spare", async () => {
    const { swapWithSpare } = await import("@/lib/whatsapp/routing-service")
    expect(await swapWithSpare(org2, main)).toEqual({ ok: true })
    const [first, second] = await Promise.all([prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: main } }), prisma.whatsAppAccount.findUniqueOrThrow({ where: { id: spare } })])
    expect(first.role).toBe("BACKUP")
    expect(first.pointToSupport).toBe(false)
    expect(second.role).toBe("CAMPAIGNS")
    expect(second.pointToSupport).toBe(true)
  }, 90_000)

  it("can swap back, and refuses when the spare cannot send or belongs to nobody", async () => {
    const { swapWithSpare } = await import("@/lib/whatsapp/routing-service")
    expect(await swapWithSpare(org2, spare)).toEqual({ ok: true })
    expect((await swapWithSpare(org2, spare)).ok).toBe(false) // already the spare
    expect((await swapWithSpare(org2, "nope")).ok).toBe(false)
    await prisma.whatsAppAccount.update({ where: { id: spare }, data: { checkOk: false } })
    const refused = await swapWithSpare(org2, main)
    expect(refused.ok).toBe(false)
    if (!refused.ok) expect(refused.message).toMatch(/no working spare/i)
    await prisma.whatsAppAccount.update({ where: { id: spare }, data: { checkOk: null } })
  }, 90_000)

  it("will not remove a number while a campaign is still to be sent from it", async () => {
    const { campaignBlockingRemoval } = await import("@/lib/whatsapp/routing-service")
    expect(await campaignBlockingRemoval(org2, main)).toBeNull()
    const template = await prisma.whatsAppTemplate.create({ data: { organizationId: org2, accountId: main, name: `t${stamp}`, language: "en", category: "UTILITY", status: "APPROVED", content: { body: "Hi", variables: [], buttons: [], header: null, footer: null } } })
    const campaign = await prisma.whatsAppCampaign.create({ data: { organizationId: org2, accountId: main, templateId: template.id, templateSnapshot: {}, name: "Diwali offer", status: "SENDING", audience: {}, values: {} } })
    expect(await campaignBlockingRemoval(org2, main)).toBe("Diwali offer")
    await prisma.whatsAppCampaign.update({ where: { id: campaign.id }, data: { status: "COMPLETED" } })
    expect(await campaignBlockingRemoval(org2, main)).toBeNull()
  }, 90_000)
})
