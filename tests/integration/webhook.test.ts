import { flushApiLogs } from "@/lib/api-log"
import { describe, expect, it, beforeEach } from "vitest"
import { prisma } from "@/lib/db"
import { createOrg, createSource } from "../helpers"
import { POST, GET } from "@/app/api/hooks/[token]/route"

async function truncateAll() {
  // Late request-log writes from earlier tests must finish first, or they can deadlock the TRUNCATE below.
  await flushApiLogs()
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Lead", "LeadSource", "ApiKey", "Membership", "Session", "Organization", "User" RESTART IDENTITY CASCADE'
  )
}

describe("generic webhook route", () => {
  beforeEach(async () => {
    await truncateAll()
  })

  it("accepts valid JSON and creates a lead", async () => {
    const { organization } = await createOrg()
    const source = await createSource(organization.id, "WEBHOOK")

    const res = await POST(
      new Request(`http://localhost/api/hooks/${source.token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Asha", email: "asha@example.com" }),
      }),
      { params: Promise.resolve({ token: source.token }) }
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ ok: true, received: 1, duplicates: 0 })

    const lead = await prisma.lead.findFirst({ where: { organizationId: organization.id } })
    expect(lead?.email).toBe("asha@example.com")
  })

  it("accepts form-encoded and array bodies", async () => {
    const { organization } = await createOrg()
    const source = await createSource(organization.id, "WEBHOOK")

    const formRes = await POST(
      new Request(`http://localhost/api/hooks/${source.token}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "name=Bob&email=bob@example.com",
      }),
      { params: Promise.resolve({ token: source.token }) }
    )
    expect(formRes.status).toBe(200)

    const arrayRes = await POST(
      new Request(`http://localhost/api/hooks/${source.token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify([{ name: "Cara" }, { name: "Dan" }]),
      }),
      { params: Promise.resolve({ token: source.token }) }
    )
    const arrayBody = await arrayRes.json()
    expect(arrayBody.received).toBe(2)

    const count = await prisma.lead.count({ where: { organizationId: organization.id } })
    expect(count).toBe(3)
  })

  it("returns 404 for an unknown token", async () => {
    const res = await POST(
      new Request("http://localhost/api/hooks/does-not-exist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
      { params: Promise.resolve({ token: "does-not-exist" }) }
    )
    expect(res.status).toBe(404)
  })

  it("returns 403 for a paused source", async () => {
    const { organization } = await createOrg()
    const source = await createSource(organization.id, "WEBHOOK")
    await prisma.leadSource.update({ where: { id: source.id }, data: { active: false } })

    const res = await POST(
      new Request(`http://localhost/api/hooks/${source.token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "X" }),
      }),
      { params: Promise.resolve({ token: source.token }) }
    )
    expect(res.status).toBe(403)
  })

  it("returns 422 for an empty body", async () => {
    const { organization } = await createOrg()
    const source = await createSource(organization.id, "WEBHOOK")

    const res = await POST(
      new Request(`http://localhost/api/hooks/${source.token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
      { params: Promise.resolve({ token: source.token }) }
    )
    expect(res.status).toBe(422)
  })

  it("returns 413 for an oversize body", async () => {
    const { organization } = await createOrg()
    const source = await createSource(organization.id, "WEBHOOK")

    const huge = "x".repeat(300 * 1024)
    const res = await POST(
      new Request(`http://localhost/api/hooks/${source.token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ notes: huge }),
      }),
      { params: Promise.resolve({ token: source.token }) }
    )
    expect(res.status).toBe(413)
  })

  it("treats a second delivery with the same response_id as a duplicate and updates lastLeadAt", async () => {
    const { organization } = await createOrg()
    const source = await createSource(organization.id, "WEBHOOK")

    const payload = JSON.stringify({ name: "Ida", response_id: "R1" })
    await POST(
      new Request(`http://localhost/api/hooks/${source.token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
      }),
      { params: Promise.resolve({ token: source.token }) }
    )
    const res2 = await POST(
      new Request(`http://localhost/api/hooks/${source.token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
      }),
      { params: Promise.resolve({ token: source.token }) }
    )
    const body2 = await res2.json()
    expect(body2).toMatchObject({ received: 0, duplicates: 1 })

    const updated = await prisma.leadSource.findUnique({ where: { id: source.id } })
    expect(updated?.lastLeadAt).not.toBeNull()
  })

  it("a GET request checks readiness", async () => {
    const { organization } = await createOrg()
    const source = await createSource(organization.id, "WEBHOOK")
    const res = await GET(new Request(`http://localhost/api/hooks/${source.token}`), {
      params: Promise.resolve({ token: source.token }),
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: "ready" })
  })
})
