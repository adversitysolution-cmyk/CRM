import { flushApiLogs } from "@/lib/api-log"
import { describe, expect, it, beforeEach } from "vitest"
import { prisma } from "@/lib/db"
import { createOrg, createSource, createApiKey } from "../helpers"
import { GET as apiLeadsGet } from "@/app/api/v1/leads/route"
import { GET as apiSourcesGet } from "@/app/api/v1/sources/route"
import { getLeadForOrg, deleteLeadForOrg } from "@/lib/queries/leads"
import { getSourceForOrg } from "@/lib/queries/sources"

async function truncateAll() {
  // Late request-log writes from earlier tests must finish first, or they can deadlock the TRUNCATE below.
  await flushApiLogs()
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Lead", "LeadSource", "ApiKey", "Membership", "Session", "Organization", "User" RESTART IDENTITY CASCADE'
  )
}

describe("tenant isolation", () => {
  beforeEach(async () => {
    await truncateAll()
  })

  it("company A cannot read company B's leads through query helpers", async () => {
    const a = await createOrg()
    const b = await createOrg()
    const sourceB = await createSource(b.organization.id)
    const leadB = await prisma.lead.create({
      data: {
        organizationId: b.organization.id,
        sourceId: sourceB.id,
        sourceType: sourceB.type,
        sourceName: sourceB.name,
        name: "B Lead",
      },
    })

    expect(await getLeadForOrg(a.organization.id, leadB.id)).toBeNull()
  })

  it("company A cannot delete company B's lead", async () => {
    const a = await createOrg()
    const b = await createOrg()
    const sourceB = await createSource(b.organization.id)
    const leadB = await prisma.lead.create({
      data: {
        organizationId: b.organization.id,
        sourceId: sourceB.id,
        sourceType: sourceB.type,
        sourceName: sourceB.name,
        name: "B Lead",
      },
    })

    const result = await deleteLeadForOrg(a.organization.id, leadB.id)
    expect(result.count).toBe(0)
    expect(await prisma.lead.findUnique({ where: { id: leadB.id } })).not.toBeNull()
  })

  it("company A cannot read company B's source", async () => {
    const a = await createOrg()
    const b = await createOrg()
    const sourceB = await createSource(b.organization.id)

    expect(await getSourceForOrg(a.organization.id, sourceB.id)).toBeNull()
  })

  it("company A's API key can never list company B's leads or sources", async () => {
    const a = await createOrg()
    const b = await createOrg()
    const sourceB = await createSource(b.organization.id)
    await prisma.lead.create({
      data: {
        organizationId: b.organization.id,
        sourceId: sourceB.id,
        sourceType: sourceB.type,
        sourceName: sourceB.name,
        name: "B Lead",
      },
    })
    const { fullKey } = await createApiKey(a.organization.id)

    const leadsRes = await apiLeadsGet(
      new Request("http://localhost/api/v1/leads", {
        headers: { authorization: `Bearer ${fullKey}` },
      })
    )
    const leadsBody = await leadsRes.json()
    expect(leadsBody.data).toEqual([])

    const sourcesRes = await apiSourcesGet(
      new Request("http://localhost/api/v1/sources", {
        headers: { authorization: `Bearer ${fullKey}` },
      })
    )
    const sourcesBody = await sourcesRes.json()
    expect(sourcesBody.data).toEqual([])
  })

  it("an API key from company A returns 401 when revoked and cannot be reused for company B", async () => {
    const a = await createOrg()
    const { key, fullKey } = await createApiKey(a.organization.id)
    await prisma.apiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } })

    const res = await apiLeadsGet(
      new Request("http://localhost/api/v1/leads", {
        headers: { authorization: `Bearer ${fullKey}` },
      })
    )
    expect(res.status).toBe(401)
  })
})
