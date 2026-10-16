import "server-only"
import { prisma } from "@/lib/db"
import { queryCampaignAudience } from "@/lib/campaign-audience"
import { audienceSchema } from "@/lib/campaign-audience-schema"

/**
 * Validates an audience selection against one workspace and returns the
 * matching leads. Shared by campaigns and journeys so both apply the same
 * ownership checks, suppression and consent rules.
 */
export async function previewAudience(organization: { id: string; timezone: string }, input: unknown, limit = 25, options: { allowPendingConsent?: boolean } = {}) {
  const parsed = audienceSchema.safeParse(input)
  if (!parsed.success) return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid audience" }
  const selection = parsed.data
  if (selection.mode === "FILTERED" && selection.sourceIds.length) {
    const count = await prisma.leadSource.count({ where: { organizationId: organization.id, id: { in: [...new Set(selection.sourceIds)] } } })
    if (count !== new Set(selection.sourceIds).size) return { ok: false as const, message: "A source was not found" }
  }
  if (selection.mode === "MANUAL" && selection.leadIds.length) {
    const count = await prisma.lead.count({ where: { organizationId: organization.id, id: { in: [...new Set(selection.leadIds)] } } })
    if (count !== new Set(selection.leadIds).size) return { ok: false as const, message: "A lead was not found" }
  }
  const result = await queryCampaignAudience(organization.id, organization.timezone, selection, prisma, limit, options.allowPendingConsent === true)
  return { ok: true as const, selection, result }
}

export async function searchOrgLeads(organizationId: string, query: string) {
  const q = query.trim().slice(0, 100)
  if (q.length < 2) return []
  return prisma.lead.findMany({
    where: { organizationId, email: { not: null }, OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] },
    select: { id: true, name: true, email: true, sourceName: true }, orderBy: { receivedAt: "desc" }, take: 25,
  })
}

export async function getOrgLeads(organizationId: string, leadIds: string[]) {
  if (!Array.isArray(leadIds) || leadIds.length > 500) return []
  return prisma.lead.findMany({ where: { organizationId, id: { in: leadIds } }, select: { id: true, name: true, email: true, sourceName: true } })
}
