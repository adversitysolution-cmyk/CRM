import { describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { queryCampaignAudience } from "@/lib/campaign-audience"

describe("campaign audience selection", () => {
  it("deduplicates leads, excludes suppressed addresses, and respects source and manual filters", async () => {
    await expect(prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({ data: { name: `audience-${Date.now()}`, companyType: "Software" } })
      const source = await tx.leadSource.create({ data: {
        organizationId: org.id, type: "WEBHOOK", name: "Website", token: `audience-${org.id}`,
      } })
      const createLead = (name: string, email: string | null, sourceId?: string) => tx.lead.create({ data: {
        organizationId: org.id, sourceType: "WEBHOOK", sourceName: sourceId ? "Website" : "Import",
        sourceId, name, email,
      } })
      const first = await createLead("First", " DUPLICATE@example.com ", source.id)
      await createLead("Second", "duplicate@example.com", source.id)
      await createLead("Suppressed", "blocked@example.com", source.id)
      await createLead("Invalid", "not-an-email", source.id)
      await createLead("Outside source", "other@example.com")
      await tx.campaignSuppression.create({ data: {
        organizationId: org.id, emailNormalized: "blocked@example.com", reason: "UNSUBSCRIBED",
      } })
      const all = await queryCampaignAudience(org.id, "UTC", {
        mode: "ALL", sourceIds: [], stages: [], leadIds: [],
      }, tx)
      expect(all).toMatchObject({ matching: 5, uniqueValid: 3, suppressed: 1, eligible: 2 })
      expect(all.recipients).toHaveLength(2)
      const filtered = await queryCampaignAudience(org.id, "UTC", {
        mode: "FILTERED", sourceIds: [source.id], stages: ["NEW"], leadIds: [],
      }, tx)
      expect(filtered).toMatchObject({ matching: 4, uniqueValid: 2, suppressed: 1, eligible: 1 })
      const manual = await queryCampaignAudience(org.id, "UTC", {
        mode: "MANUAL", sourceIds: [], stages: [], leadIds: [first.id],
      }, tx)
      expect(manual).toMatchObject({ matching: 1, uniqueValid: 1, suppressed: 0, eligible: 1 })
      throw new Error("ROLLBACK_AUDIENCE_TEST")
    }, { timeout: 30_000 })).rejects.toThrow("ROLLBACK_AUDIENCE_TEST")
  }, 40_000)
})
