import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { campaignToken } from "@/lib/campaign-delivery"
import { GET as click } from "@/app/api/journeys/click/[messageId]/route"
import { GET as open } from "@/app/api/journeys/open/[messageId]/route"
import { GET as unsubscribeGet, POST as unsubscribePost } from "@/app/api/journeys/unsubscribe/[messageId]/route"

// Creates real rows (the routes use their own DB connection) and removes the
// whole workspace afterwards; cascades clean up every journey table.
const marker = `journey-tracking-${Date.now()}`
const call = (route: typeof click, path: string, messageId: string, method = "GET") =>
  route(new Request(`http://localhost:3000${path}`, { method }), { params: Promise.resolve({ messageId }) })

describe("journey tracking endpoints", () => {
  afterAll(async () => { await prisma.organization.deleteMany({ where: { name: marker } }) })

  it("records clicks and opens, never lets GET unsubscribe, and unsubscribes on POST", async () => {
    const org = await prisma.organization.create({ data: { name: marker, companyType: "Software" } })
    const lead = await prisma.lead.create({ data: { organizationId: org.id, sourceType: "WEBHOOK", sourceName: "Website", name: "Example", email: "Lead@Example.test" } })
    const journey = await prisma.journey.create({ data: { organizationId: org.id, name: "Tracking" } })
    const version = await prisma.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: { nodes: [], edges: [] } } })
    const enrollment = await prisma.journeyEnrollment.create({ data: { organizationId: org.id, journeyId: journey.id, versionId: version.id, leadId: lead.id, status: "WAITING" } })
    const message = await prisma.journeyMessage.create({ data: { organizationId: org.id, enrollmentId: enrollment.id, nodeId: "n1", toAddress: "Lead@Example.test", status: "SENT", sentAt: new Date(), trackedUrl: "https://example.com/book" } })
    const id = message.id
    const events = async (type: "CLICKED" | "OPENED" | "UNSUBSCRIBED") => prisma.journeyMessageEvent.count({ where: { messageId: id, type } })

    // Signed click: redirects and records the URL.
    const dest = "https://example.com/book"
    const ok = await call(click, `/api/journeys/click/${id}?url=${encodeURIComponent(dest)}&token=${campaignToken("jclick", id, dest)}`, id)
    expect(ok.status).toBe(302)
    expect(ok.headers.get("location")).toBe(dest)
    expect(await events("CLICKED")).toBe(1)
    expect((await prisma.journeyMessageEvent.findFirst({ where: { messageId: id, type: "CLICKED" } }))?.url).toBe(dest)

    // A token for one URL can't be reused for another (no open redirect), and a bad token records nothing.
    const evil = await call(click, `/api/journeys/click/${id}?url=${encodeURIComponent("https://evil.example")}&token=${campaignToken("jclick", id, dest)}`, id)
    expect(evil.status).toBe(400)
    const noToken = await call(click, `/api/journeys/click/${id}?url=${encodeURIComponent(dest)}&token=zzz`, id)
    expect(noToken.status).toBe(400)
    expect(await events("CLICKED")).toBe(1)

    // Opens are deduplicated per message; a bad token is ignored but still returns the pixel.
    for (let i = 0; i < 2; i++) expect((await call(open, `/api/journeys/open/${id}?token=${campaignToken("jopen", id)}`, id)).status).toBe(200)
    await call(open, `/api/journeys/open/${id}?token=bad`, id)
    expect(await events("OPENED")).toBe(1)

    // Unsubscribe: wrong-purpose token rejected; GET only shows a form; POST does the work.
    const wrong = await call(unsubscribeGet, `/api/journeys/unsubscribe/${id}?token=${campaignToken("jclick", id)}`, id)
    expect(wrong.status).toBe(404)
    const token = campaignToken("junsub", id)
    const form = await call(unsubscribeGet, `/api/journeys/unsubscribe/${id}?token=${token}`, id)
    expect(form.status).toBe(200)
    expect(await prisma.campaignSuppression.count({ where: { organizationId: org.id } })).toBe(0)
    const done = await call(unsubscribePost, `/api/journeys/unsubscribe/${id}?token=${token}`, id, "POST")
    expect(done.status).toBe(200)
    expect(await prisma.campaignSuppression.count({ where: { organizationId: org.id, emailNormalized: "lead@example.test" } })).toBe(1)
    expect((await prisma.emailConsent.findFirst({ where: { organizationId: org.id } }))?.status).toBe("UNSUBSCRIBED")
    expect(await events("UNSUBSCRIBED")).toBe(1)
    const after = await prisma.journeyEnrollment.findUnique({ where: { id: enrollment.id } })
    expect(after?.status).toBe("EXITED")
    expect(after?.exitReason).toBe("unsubscribed")

    // Events on a message that was never sent are ignored.
    const unsent = await prisma.journeyMessage.create({ data: { organizationId: org.id, enrollmentId: enrollment.id, nodeId: "n2", toAddress: "x@example.test", status: "QUEUED" } })
    await call(open, `/api/journeys/open/${unsent.id}?token=${campaignToken("jopen", unsent.id)}`, unsent.id)
    expect(await prisma.journeyMessageEvent.count({ where: { messageId: unsent.id } })).toBe(0)
  }, 60_000)
})
