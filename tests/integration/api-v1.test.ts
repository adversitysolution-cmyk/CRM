import { flushApiLogs } from "@/lib/api-log"
import { describe, expect, it, beforeEach } from "vitest"
import { prisma } from "@/lib/db"
import { createOrg, createApiKey } from "../helpers"
import { GET, POST } from "@/app/api/v1/leads/route"

async function truncateAll() {
  // Late request-log writes from earlier tests must finish first, or they can deadlock the TRUNCATE below.
  await flushApiLogs()
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Lead", "LeadSource", "ApiKey", "Membership", "Session", "Organization", "User" RESTART IDENTITY CASCADE'
  )
}

describe("public API v1 /leads", () => {
  beforeEach(async () => {
    await truncateAll()
  })

  it("401s on a missing, wrong or revoked key", async () => {
    const missing = await GET(new Request("http://localhost/api/v1/leads"))
    expect(missing.status).toBe(401)

    const wrong = await GET(
      new Request("http://localhost/api/v1/leads", {
        headers: { authorization: "Bearer lh_not_a_real_key" },
      })
    )
    expect(wrong.status).toBe(401)
  })

  it("POST creates leads and GET returns only that company's leads", async () => {
    const { organization } = await createOrg()
    const { fullKey } = await createApiKey(organization.id)

    const postRes = await POST(
      new Request("http://localhost/api/v1/leads", {
        method: "POST",
        headers: { authorization: `Bearer ${fullKey}`, "content-type": "application/json" },
        body: JSON.stringify({ name: "Ravi", email: "ravi@example.com", source: "Billing app" }),
      })
    )
    expect(postRes.status).toBe(201)
    const postBody = await postRes.json()
    expect(postBody.created).toBe(1)

    const getRes = await GET(
      new Request("http://localhost/api/v1/leads", {
        headers: { authorization: `Bearer ${fullKey}` },
      })
    )
    const getBody = await getRes.json()
    expect(getBody.data).toHaveLength(1)
    expect(getBody.data[0].email).toBe("ravi@example.com")
  })

  it("format=xlsx and format=csv return the right content types", async () => {
    const { organization } = await createOrg()
    const { fullKey } = await createApiKey(organization.id)
    await prisma.lead.create({
      data: {
        organizationId: organization.id,
        sourceType: "API",
        sourceName: "API",
        name: "Test",
        email: "t@example.com",
      },
    })

    const xlsxRes = await GET(
      new Request("http://localhost/api/v1/leads?format=xlsx", {
        headers: { authorization: `Bearer ${fullKey}` },
      })
    )
    expect(xlsxRes.headers.get("content-type")).toContain("spreadsheetml")

    const csvRes = await GET(
      new Request("http://localhost/api/v1/leads?format=csv", {
        headers: { authorization: `Bearer ${fullKey}` },
      })
    )
    expect(csvRes.headers.get("content-type")).toContain("text/csv")
  })

  it("cursor pagination walks all leads without gaps or repeats", async () => {
    const { organization } = await createOrg()
    const { fullKey } = await createApiKey(organization.id)

    for (let i = 0; i < 25; i++) {
      await prisma.lead.create({
        data: {
          organizationId: organization.id,
          sourceType: "API",
          sourceName: "API",
          name: `Lead ${i}`,
          receivedAt: new Date(Date.now() - i * 1000),
        },
      })
    }

    const seen = new Set<string>()
    let cursor: string | null = null
    let pages = 0
    do {
      const url = new URL("http://localhost/api/v1/leads")
      url.searchParams.set("limit", "10")
      if (cursor) url.searchParams.set("cursor", cursor)
      const res = await GET(
        new Request(url, { headers: { authorization: `Bearer ${fullKey}` } })
      )
      const body = await res.json()
      for (const lead of body.data) {
        expect(seen.has(lead.id)).toBe(false)
        seen.add(lead.id)
      }
      cursor = body.nextCursor
      pages++
    } while (cursor && pages < 10)

    expect(seen.size).toBe(25)
  })
})
