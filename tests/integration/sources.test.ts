import { flushApiLogs } from "@/lib/api-log"
import { describe, expect, it, beforeEach } from "vitest"
import { prisma } from "@/lib/db"
import { createOrg } from "../helpers"
import { randomToken } from "@/lib/crypto"

async function truncateAll() {
  // Late request-log writes from earlier tests must finish first, or they can deadlock the TRUNCATE below.
  await flushApiLogs()
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Lead", "LeadSource", "ApiKey", "Membership", "Session", "Organization", "User" RESTART IDENTITY CASCADE'
  )
}

describe("sources", () => {
  beforeEach(async () => {
    await truncateAll()
  })

  it("creating a Meta source with the same Page id twice fails", async () => {
    const { organization } = await createOrg()
    await prisma.leadSource.create({
      data: {
        organizationId: organization.id,
        type: "META_LEAD_ADS",
        name: "Page A",
        token: randomToken(32),
        externalRef: "page123",
      },
    })

    await expect(
      prisma.leadSource.create({
        data: {
          organizationId: organization.id,
          type: "META_LEAD_ADS",
          name: "Page A again",
          token: randomToken(32),
          externalRef: "page123",
        },
      })
    ).rejects.toThrow()
  })

  it("deleting a source keeps its leads with sourceId null", async () => {
    const { organization } = await createOrg()
    const source = await prisma.leadSource.create({
      data: {
        organizationId: organization.id,
        type: "WEBHOOK",
        name: "Website",
        token: randomToken(32),
      },
    })
    const lead = await prisma.lead.create({
      data: {
        organizationId: organization.id,
        sourceId: source.id,
        sourceType: source.type,
        sourceName: source.name,
        name: "Kept Lead",
      },
    })

    await prisma.leadSource.delete({ where: { id: source.id } })

    const found = await prisma.lead.findUnique({ where: { id: lead.id } })
    expect(found?.sourceId).toBeNull()
    expect(found?.sourceName).toBe("Website")
  })
})
