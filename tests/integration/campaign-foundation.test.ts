import { describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"

// The transaction deliberately rolls back: it verifies the new relations
// against PostgreSQL without leaving campaign or lead data in the test DB.
describe("email campaign foundation", () => {
  it("keeps recipient history for multiple campaigns on one lead", async () => {
    const marker = `campaign-foundation-${Date.now()}`
    await expect(prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({ data: { name: marker, companyType: "Software" } })
      const lead = await tx.lead.create({ data: {
        organizationId: org.id, sourceType: "WEBHOOK", sourceName: "Website", name: "Example", email: "Example@Domain.test",
      } })
      const folder = await tx.campaignFolder.create({ data: { organizationId: org.id, name: "Festivals" } })
      const tag = await tx.campaignTag.create({ data: { organizationId: org.id, name: "Offers" } })
      const campaigns = []
      for (const name of ["Diwali", "Christmas"]) {
        campaigns.push(await tx.campaign.create({
          data: { organizationId: org.id, channel: "EMAIL", name, folderId: folder.id,
            email: { create: {} }, tags: { create: { tagId: tag.id } } },
        }))
      }
      for (const campaign of campaigns) {
        const recipient = await tx.campaignRecipient.create({ data: {
          campaignId: campaign.id, leadId: lead.id, email: lead.email!, emailNormalized: lead.email!.toLowerCase(),
          name: lead.name, sourceName: lead.sourceName,
        } })
        await tx.campaignEvent.create({ data: { recipientId: recipient.id, type: "CLICKED", occurredAt: new Date(), url: "https://example.test/offer" } })
      }
      const history = await tx.campaignRecipient.findMany({ where: { leadId: lead.id }, include: { campaign: true, events: true } })
      expect(history).toHaveLength(2)
      expect(history.map((row) => row.campaign.name).sort()).toEqual(["Christmas", "Diwali"])
      expect(history.every((row) => row.events[0]?.type === "CLICKED")).toBe(true)
      throw new Error("ROLLBACK_CAMPAIGN_TEST")
    }, { timeout: 30_000 })).rejects.toThrow("ROLLBACK_CAMPAIGN_TEST")
    expect(await prisma.organization.count({ where: { name: marker } })).toBe(0)
  }, 40_000)
})
