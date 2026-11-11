import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { onPurchase, ensureReceiptLink, loadPurchaseTokens } from "@/lib/after-sales"
import { warrantyEnd } from "@/lib/after-sales-rules"
import { routeLeadsToPlans } from "@/lib/journeys/plan-routing"
import { recordView } from "@/lib/tracked-links"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
let organizationId = ""
let userId = ""
let laptopId = ""
let mouseId = ""
let counter = 0

const lead = (name: string) => prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name, phone: `+9198000${String(10000 + ++counter)}` } })
const graph = { nodes: [{ id: "t1", type: "trigger.new_lead", position: { x: 0, y: 0 }, config: {} }, { id: "w1", type: "rule.wait", position: { x: 0, y: 0 }, config: { amount: 3, unit: "days" } }, { id: "e1", type: "action.end", position: { x: 0, y: 0 }, config: {} }], edges: [{ id: "a", source: "t1", target: "w1", sourceHandle: "default" }, { id: "b", source: "w1", target: "e1", sourceHandle: "default" }] }

async function plan(name: string, purpose: "FOLLOW_UP" | "NURTURE" | "AFTER_SALES", priority: number, match: unknown = {}) {
  const journey = await prisma.journey.create({ data: { organizationId, name, status: "ACTIVE", isPlan: true, planPurpose: purpose, planPriority: priority, planMatch: match as Prisma.InputJsonValue, draftGraph: graph as Prisma.InputJsonValue } })
  const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: graph as Prisma.InputJsonValue } })
  await prisma.journey.update({ where: { id: journey.id }, data: { activeVersionId: version.id } })
  return journey
}
const sale = (leadId: string, productId: string, name: string) => prisma.productSale.create({ data: { organizationId, productId, leadId, productName: name, quantity: 1, unitPrice: 50000, createdById: userId, warrantyUntil: warrantyEnd(new Date(), 12) } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id
  organizationId = organization.id
  await prisma.organization.update({ where: { id: organizationId }, data: { autoAssignLeads: false, reviewUrl: "https://example.com/review" } })
  laptopId = (await prisma.product.create({ data: { organizationId, name: "Laptop", warrantyMonths: 12 } })).id
  mouseId = (await prisma.product.create({ data: { organizationId, name: "Mouse" } })).id
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 60_000)

describe("after a purchase", () => {
  it("stops the sales plan, starts the after-sales plan, and clears the barrier", async () => {
    const selling = await plan("Selling", "FOLLOW_UP", 10)
    const care = await plan("Care", "AFTER_SALES", 10)
    const buyer = await lead("Buyer")
    await prisma.lead.update({ where: { id: buyer.id }, data: { barrier: "PRICE", barrierAt: new Date() } })
    await routeLeadsToPlans(organizationId, [buyer.id], "FOLLOW_UP")
    expect(await prisma.journeyEnrollment.count({ where: { leadId: buyer.id, journeyId: selling.id, status: { in: ["ACTIVE", "WAITING"] } } })).toBe(1)

    await sale(buyer.id, laptopId, "Laptop")
    await onPurchase({ organizationId, leadId: buyer.id })

    const ended = await prisma.journeyEnrollment.findFirstOrThrow({ where: { leadId: buyer.id, journeyId: selling.id } })
    expect(ended.status).toBe("EXITED")
    expect(ended.exitReason).toBe("purchased")
    expect(await prisma.journeyEnrollment.count({ where: { leadId: buyer.id, journeyId: care.id, status: { in: ["ACTIVE", "WAITING"] } } })).toBe(1)
    const after = await prisma.lead.findUniqueOrThrow({ where: { id: buyer.id } })
    expect(after.barrier).toBeNull()
    expect(await prisma.leadEvent.count({ where: { leadId: buyer.id, type: "PURCHASE" } })).toBe(1)
  })

  it("does not start a second care plan while one is running, but starts a new run after a repeat purchase", async () => {
    const care = await prisma.journey.findFirstOrThrow({ where: { organizationId, name: "Care" } })
    const buyer = await lead("Repeat buyer")
    await sale(buyer.id, laptopId, "Laptop")
    await onPurchase({ organizationId, leadId: buyer.id })
    await onPurchase({ organizationId, leadId: buyer.id })
    expect(await prisma.journeyEnrollment.count({ where: { leadId: buyer.id, journeyId: care.id } })).toBe(1)

    await prisma.journeyEnrollment.updateMany({ where: { leadId: buyer.id, journeyId: care.id }, data: { status: "COMPLETED", completedAt: new Date(), nextRunAt: null } })
    await sale(buyer.id, mouseId, "Mouse")
    await onPurchase({ organizationId, leadId: buyer.id })
    const runs = await prisma.journeyEnrollment.findMany({ where: { leadId: buyer.id, journeyId: care.id }, orderBy: { cycle: "asc" } })
    expect(runs.map((run) => run.cycle)).toEqual([1, 2])
    expect(runs[1].status).not.toBe("COMPLETED")
  })

  it("wakes an inactive customer", async () => {
    const quiet = await lead("Quiet buyer")
    await prisma.lead.update({ where: { id: quiet.id }, data: { dormantAt: new Date() } })
    await onPurchase({ organizationId, leadId: quiet.id })
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: quiet.id } })).dormantAt).toBeNull()
  })

  it("gives each product its own care plan through the purchased rule", async () => {
    const accessory = await plan("Accessory care", "AFTER_SALES", 5, { match: "all", rules: [{ field: "purchased", op: "in", values: [mouseId] }] })
    const mouseBuyer = await lead("Mouse buyer")
    await sale(mouseBuyer.id, mouseId, "Mouse")
    await onPurchase({ organizationId, leadId: mouseBuyer.id })
    expect(await prisma.journeyEnrollment.count({ where: { leadId: mouseBuyer.id, journeyId: accessory.id } })).toBe(1)
    const laptopBuyer = await lead("Laptop buyer")
    await sale(laptopBuyer.id, laptopId, "Laptop")
    await onPurchase({ organizationId, leadId: laptopBuyer.id })
    expect(await prisma.journeyEnrollment.count({ where: { leadId: laptopBuyer.id, journeyId: accessory.id } })).toBe(0)
  })
})

describe("receipt and warranty card", () => {
  it("creates one link per sale and fills the purchase tokens from it", async () => {
    const buyer = await lead("Receipt buyer")
    const bought = await sale(buyer.id, laptopId, "Laptop")
    const first = await ensureReceiptLink({ organizationId, leadId: buyer.id, saleId: bought.id })
    const again = await ensureReceiptLink({ organizationId, leadId: buyer.id, saleId: bought.id })
    expect(again.id).toBe(first.id)
    const tokens = await loadPurchaseTokens({ organizationId, leadId: buyer.id, timeZone: "Asia/Kolkata", reviewUrl: "https://example.com/review" })
    expect(tokens?.product).toBe("Laptop")
    expect(tokens?.price).toBe("₹50,000")
    expect(tokens?.warrantyUntil).toBeTruthy()
    expect(tokens?.receiptLink).toMatch(new RegExp(`/r/${first.token}$`))
    expect(await loadPurchaseTokens({ organizationId, leadId: (await lead("No sale")).id, timeZone: "UTC", reviewUrl: null })).toBeNull()
  })

  it("counts a person opening it but not a link preview", async () => {
    const buyer = await lead("Opener")
    const bought = await sale(buyer.id, laptopId, "Laptop")
    const link = await ensureReceiptLink({ organizationId, leadId: buyer.id, saleId: bought.id })
    await recordView(link.token, "WhatsApp/2.23 A")
    expect((await prisma.trackedLink.findUniqueOrThrow({ where: { id: link.id } })).clickCount).toBe(0)
    await recordView(link.token, BROWSER)
    expect((await prisma.trackedLink.findUniqueOrThrow({ where: { id: link.id } })).clickCount).toBe(1)
  })
})
