import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { POST } from "@/app/api/track/collect/route"
import { purgeOldVisits } from "@/lib/site-tracking"
import { runDueEnrollments } from "@/lib/journeys/engine"
import { createOrg } from "../helpers"

// Creates its own workspace and removes it afterwards, so it is safe to run against the shared test database.
let organizationId = ""
let userId = ""
let key = ""
let productId = ""
let counter = 0
const visitor = () => `visitor${String(++counter).padStart(2, "0")}${"x".repeat(14)}`

async function send(body: Record<string, unknown>, origin: string | null = "https://www.technest.in") {
  const headers: Record<string, string> = { "content-type": "text/plain" }
  if (origin) headers.origin = origin
  const response = await POST(new Request("http://localhost/api/track/collect", { method: "POST", headers, body: JSON.stringify({ k: key, ...body }) }))
  return response.status
}
const view = (v: string, path: string, extra: Record<string, unknown> = {}) => send({ t: "view", v, url: `https://technest.in${path}`, title: "Page", ...extra })
const lead = (name: string, extra: Record<string, unknown> = {}) => prisma.lead.create({ data: { organizationId, sourceType: "WEBHOOK", sourceName: "Test", name, assignedToId: userId, ...extra } })

beforeAll(async () => {
  const { user, organization } = await createOrg()
  userId = user.id
  organizationId = organization.id
  key = `lh_${"k".repeat(20)}`
  await prisma.organization.update({ where: { id: organizationId }, data: { trackingKey: key, trackingDomains: ["technest.in"], autoAssignLeads: false } })
  productId = (await prisma.product.create({ data: { organizationId, name: "MacBook Air", productUrl: "https://technest.in/laptops/macbook-air" } })).id
}, 90_000)

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}, 60_000)

describe("who may report", () => {
  it("accepts a listed site and refuses everything else", async () => {
    expect(await view(visitor(), "/")).toBe(204)
    expect(await send({ t: "view", v: visitor(), url: "https://evil.com/" }, "https://evil.com")).toBe(403)
    expect(await send({ t: "view", v: visitor(), url: "https://technest.in/" }, null)).toBe(400)
    expect(await send({ t: "view", v: "short", url: "https://technest.in/" })).toBe(400)
    expect(await send({ t: "nope", v: visitor() })).toBe(400)
    expect(await POST(new Request("http://x/", { method: "POST", headers: { origin: "https://technest.in" }, body: JSON.stringify({ k: "lh_wrongwrongwrongwrong", v: visitor(), t: "view" }) })).then((r) => r.status)).toBe(403)
  })
  it("refuses a page on a site that is not listed even if the sender is", async () => {
    const v = visitor()
    await send({ t: "view", v, url: "https://other.com/page" })
    expect(await prisma.sitePageView.count({ where: { visitor: { visitorKey: v } } })).toBe(1)
  })
})

describe("what is stored", () => {
  it("keeps host, path and title only, never the query, and recognises a product page", async () => {
    const v = visitor()
    await view(v, "/laptops/macbook-air/?email=asha@example.com&q=secret")
    const row = await prisma.sitePageView.findFirstOrThrow({ where: { visitor: { visitorKey: v } } })
    expect(row.host).toBe("technest.in")
    expect(row.path).toBe("/laptops/macbook-air")
    expect(row.productId).toBe(productId)
    expect(JSON.stringify(row)).not.toContain("secret")
  })
  it("counts a quick refresh once", async () => {
    const v = visitor()
    await view(v, "/pricing")
    await view(v, "/pricing")
    expect(await prisma.sitePageView.count({ where: { visitor: { visitorKey: v } } })).toBe(1)
  })
})

describe("knowing the customer", () => {
  it("ties a browser to the lead whose link brought them, tells the owner once, and wakes an inactive lead", async () => {
    const asha = await lead("Asha", { dormantAt: new Date(Date.now() - 86_400_000) })
    const link = await prisma.trackedLink.create({ data: { token: "ashatok12345", organizationId, leadId: asha.id, kind: "PRODUCT", productId } })
    const v = visitor()
    await view(v, "/before") // anonymous first
    await view(v, "/laptops/macbook-air", { lhv: link.token })
    const visitorRow = await prisma.siteVisitor.findFirstOrThrow({ where: { organizationId, visitorKey: v } })
    expect(visitorRow.leadId).toBe(asha.id)
    const after = await prisma.lead.findUniqueOrThrow({ where: { id: asha.id } })
    expect(after.dormantAt).toBeNull()
    expect(after.lastEngagedAt).not.toBeNull()
    await view(v, "/pricing")
    await view(v, "/contact")
    const events = await prisma.leadEvent.findMany({ where: { leadId: asha.id, type: "SITE_VISIT" } })
    expect(events.some((event) => /Recognised on your website/.test(event.summary))).toBe(true)
    expect(events.filter((event) => /^Visited your website/.test(event.summary)).length).toBe(1)
    expect(await prisma.notification.count({ where: { recipientId: userId, dedupeKey: { startsWith: `site-visit:${asha.id}:` } } })).toBe(1)
  })

  it("ignores a link tag from another workspace", async () => {
    const other = await createOrg()
    try {
      const stranger = await prisma.lead.create({ data: { organizationId: other.organization.id, sourceType: "WEBHOOK", sourceName: "T", name: "Stranger" } })
      await prisma.trackedLink.create({ data: { token: "strangertok1", organizationId: other.organization.id, leadId: stranger.id, kind: "FILE" } })
      const v = visitor()
      await view(v, "/", { lhv: "strangertok1" })
      expect((await prisma.siteVisitor.findFirstOrThrow({ where: { organizationId, visitorKey: v } })).leadId).toBeNull()
    } finally {
      await prisma.organization.deleteMany({ where: { id: other.organization.id } })
      await prisma.user.deleteMany({ where: { id: other.user.id } })
    }
  })

  it("identifies by email or phone only when exactly one lead matches", async () => {
    const mina = await lead("Mina", { email: "mina@example.com", phone: "+919811100001" })
    await lead("Twin A", { email: "twin@example.com" })
    await lead("Twin B", { email: "TWIN@example.com" })
    const v1 = visitor(), v2 = visitor(), v3 = visitor(), v4 = visitor()
    expect(await send({ t: "identify", v: v1, email: "Mina@Example.com" })).toBe(204)
    expect(await send({ t: "identify", v: v2, phone: "+919811100001" })).toBe(204)
    expect(await send({ t: "identify", v: v3, email: "twin@example.com" })).toBe(204)
    expect(await send({ t: "identify", v: v4, email: "nobody@example.com" })).toBe(204)
    const linked = async (v: string) => (await prisma.siteVisitor.findFirst({ where: { organizationId, visitorKey: v } }))?.leadId ?? null
    expect(await linked(v1)).toBe(mina.id)
    expect(await linked(v2)).toBe(mina.id)
    expect(await linked(v3)).toBeNull()
    expect(await linked(v4)).toBeNull()
  })
})

describe("journeys and housekeeping", () => {
  it("lets a journey ask whether the lead visited the website", async () => {
    const nodes = [
      { id: "t", type: "trigger.new_lead", position: { x: 0, y: 0 }, config: {} },
      { id: "c", type: "rule.condition", position: { x: 0, y: 0 }, config: { match: "all", rules: [{ field: "visited_site", op: "true" }] } },
      { id: "y", type: "action.end", position: { x: 0, y: 0 }, config: {} },
      { id: "n", type: "action.end", position: { x: 0, y: 0 }, config: {} },
    ]
    const graph = { nodes, edges: [{ id: "1", source: "t", target: "c", sourceHandle: "default" }, { id: "2", source: "c", target: "y", sourceHandle: "yes" }, { id: "3", source: "c", target: "n", sourceHandle: "no" }] }
    const journey = await prisma.journey.create({ data: { organizationId, name: "Visit check", status: "ACTIVE", draftGraph: graph } })
    const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph } })
    await prisma.journey.update({ where: { id: journey.id }, data: { activeVersionId: version.id } })
    const visited = await lead("Visited")
    const silent = await lead("Silent")
    const enroll = (leadId: string) => prisma.journeyEnrollment.create({ data: { organizationId, journeyId: journey.id, versionId: version.id, leadId, currentNodeId: "c", nextRunAt: new Date(Date.now() - 1000), enrolledAt: new Date(Date.now() - 3_600_000) } })
    const a = await enroll(visited.id), b = await enroll(silent.id)
    const vis = await prisma.siteVisitor.create({ data: { organizationId, visitorKey: visitor(), leadId: visited.id } })
    await prisma.sitePageView.create({ data: { organizationId, visitorId: vis.id, host: "technest.in", path: "/x" } })
    await runDueEnrollments(200, { onlyOrganizationId: organizationId })
    const outcome = async (id: string) => (await prisma.journeyStepRun.findFirstOrThrow({ where: { enrollmentId: id, nodeId: "c" } })).outcome
    expect(await outcome(a.id)).toBe("yes")
    expect(await outcome(b.id)).toBe("no")
  }, 90_000)

  it("removes old views and anonymous visitors, keeps known customers", async () => {
    const old = new Date(Date.now() - 100 * 86_400_000)
    const anon = await prisma.siteVisitor.create({ data: { organizationId, visitorKey: visitor(), lastSeenAt: old } })
    await prisma.sitePageView.create({ data: { organizationId, visitorId: anon.id, host: "technest.in", path: "/old", viewedAt: old } })
    const known = await lead("Known")
    const kept = await prisma.siteVisitor.create({ data: { organizationId, visitorKey: visitor(), lastSeenAt: old, leadId: known.id } })
    await purgeOldVisits()
    expect(await prisma.sitePageView.count({ where: { visitorId: anon.id } })).toBe(0)
    expect(await prisma.siteVisitor.count({ where: { id: anon.id } })).toBe(0)
    expect(await prisma.siteVisitor.count({ where: { id: kept.id } })).toBe(1)
  })
})
