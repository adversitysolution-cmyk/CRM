import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { listLeadsPage } from "@/lib/queries/leads"

const marker = `security-attacks-${Date.now()}`
let organizationId: string | null = null

afterAll(async () => {
  if (organizationId) await prisma.organization.deleteMany({ where: { id: organizationId } })
})

describe("injection resistance", () => {
  it("treats SQL metacharacters as lead data and query text", async () => {
    const organization = await prisma.organization.create({
      data: { name: marker, companyType: "Security test" },
    })
    organizationId = organization.id
    const payload = `Robert'); DROP TABLE "Lead";--`
    const lead = await prisma.lead.create({
      data: {
        organizationId: organization.id,
        sourceType: "API",
        sourceName: "Security test",
        name: payload,
        email: "security@example.test",
      },
    })

    const result = await listLeadsPage({
      organizationId: organization.id,
      timeZone: "UTC",
      filters: { q: payload },
      page: 1,
    })

    expect(result.total).toBe(1)
    expect(result.leads[0]?.id).toBe(lead.id)
    expect(await prisma.lead.count({ where: { organizationId: organization.id } })).toBe(1)
  })
})

