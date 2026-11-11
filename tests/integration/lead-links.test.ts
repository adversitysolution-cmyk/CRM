import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/password"
import { ensureLink, linkUrl, recordView } from "@/lib/tracked-links"
import { getTodayLists } from "@/lib/queries/today"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
let organizationId = ""
const userIds: string[] = []
let ravi = ""
let leadId = ""
let productId = ""

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userIds.push(user.id)
  organizationId = organization.id
  const worker = await prisma.user.create({ data: { email: `ravi-${Date.now()}@example.com`, name: "Ravi", passwordHash: await hashPassword("a-very-long-test-password") } })
  userIds.push(worker.id)
  ravi = worker.id
  await prisma.membership.create({ data: { userId: ravi, organizationId, role: "TELECALLER" } })
  const lead = await prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name: "Asha", assignedToId: ravi, assignedAt: new Date() } })
  leadId = lead.id
  const product = await prisma.product.create({ data: { organizationId, name: "Lenovo IdeaPad Slim 3" } })
  productId = product.id
}, 60_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}, 60_000)

describe("tracked links", () => {
  it("makes one link per lead and product and reuses it", async () => {
    const first = await ensureLink({ organizationId, leadId, createdById: ravi, kind: "PRODUCT", productId })
    const again = await ensureLink({ organizationId, leadId, createdById: ravi, kind: "PRODUCT", productId })
    expect(again.id).toBe(first.id)
    expect(linkUrl("PRODUCT", first.token)).toMatch(/\/p\/[A-Za-z0-9_-]{12}$/)
  }, 60_000)

  it("ignores a link preview, then records a real open: marks the lead, writes the timeline and tells the owner", async () => {
    const link = await ensureLink({ organizationId, leadId, createdById: ravi, kind: "PRODUCT", productId })
    await recordView(link.token, "WhatsApp/2.23.20.0 A")
    expect((await prisma.trackedLink.findUniqueOrThrow({ where: { id: link.id } })).clickCount).toBe(0)

    await recordView(link.token, BROWSER)
    const opened = await prisma.trackedLink.findUniqueOrThrow({ where: { id: link.id } })
    expect(opened.clickCount).toBe(1)
    expect(opened.firstClickedAt).not.toBeNull()
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: leadId } })).lastEngagedAt).not.toBeNull()
    const event = await prisma.leadEvent.findFirstOrThrow({ where: { leadId, type: "LINK_VIEWED" } })
    expect(event.summary).toContain("Lenovo IdeaPad Slim 3")
    expect(event.summary).toContain("for the first time")
    expect(await prisma.notification.count({ where: { recipientId: ravi, type: "LINK_VIEWED" } })).toBe(1)

    // A refresh a moment later is the same visit.
    await recordView(link.token, BROWSER)
    expect((await prisma.trackedLink.findUniqueOrThrow({ where: { id: link.id } })).clickCount).toBe(1)
  }, 60_000)

  it("does nothing for an unknown token", async () => {
    await expect(recordView("does-not-exist", BROWSER)).resolves.toBeUndefined()
  }, 60_000)

  it("puts the lead on Today as someone who looked at what was sent, until a person speaks to them", async () => {
    const before = await getTodayLists({ organizationId, userId: ravi, manager: false })
    expect(before.interested.map((lead) => lead.id)).toContain(leadId)
    await prisma.lead.update({ where: { id: leadId }, data: { lastContactedAt: new Date(Date.now() + 1000) } })
    const after = await getTodayLists({ organizationId, userId: ravi, manager: false })
    expect(after.interested.map((lead) => lead.id)).not.toContain(leadId)
  }, 60_000)
})
