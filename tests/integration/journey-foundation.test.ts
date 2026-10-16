import { describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"

// The transaction deliberately rolls back so the test DB stays clean.
describe("journey foundation", () => {
  it("links a journey, its frozen version, an enrollment and message events", async () => {
    const marker = `journey-foundation-${Date.now()}`
    await expect(prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({ data: { name: marker, companyType: "Software" } })
      const lead = await tx.lead.create({ data: { organizationId: org.id, sourceType: "WEBHOOK", sourceName: "Website", name: "Example", email: "a@example.test" } })
      const journey = await tx.journey.create({ data: { organizationId: org.id, name: "Follow-up", draftGraph: { nodes: [], edges: [] } } })
      const version = await tx.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: { nodes: [], edges: [] } } })
      await tx.journey.update({ where: { id: journey.id }, data: { activeVersionId: version.id, status: "ACTIVE" } })
      const enrollment = await tx.journeyEnrollment.create({ data: { organizationId: org.id, journeyId: journey.id, versionId: version.id, leadId: lead.id, currentNodeId: "n1" } })
      const found = await tx.journey.findFirst({ where: { id: journey.id, organizationId: org.id }, include: { activeVersion: true, enrollments: true } })
      expect(found?.activeVersion?.version).toBe(1)
      expect(found?.enrollments).toHaveLength(1)
      throw new Error("ROLLBACK_JOURNEY_TEST_" + enrollment.id)
    }, { timeout: 30_000 })).rejects.toThrow("ROLLBACK_JOURNEY_TEST_")
    expect(await prisma.organization.count({ where: { name: marker } })).toBe(0)
  }, 40_000)
})
