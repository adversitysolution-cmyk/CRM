import { Prisma, type LeadSource, type SourceType } from "@prisma/client"
import { prisma } from "@/lib/db"
import { normalizePayload, type NormalizedLead } from "@/lib/normalize"
import { getEntryStageForPipeline } from "@/lib/stage"
import { fireJourneyTriggers } from "@/lib/journeys/triggers"
import { assignUnowned } from "@/lib/lead-assignment"

export type IngestSource = Pick<LeadSource, "id" | "organizationId" | "type" | "name" | "pipelineId" | "defaultAssigneeId">

export type IngestResult = {
  created: number
  duplicates: number
  ids: string[]
}

/**
 * Normalizes and stores leads for a given source. Every source type (generic
 * webhook, Google Ads, Meta, the public API) funnels through this one function.
 */
export async function ingestLeads({
  organizationId,
  source,
  payload,
  extraData,
}: {
  organizationId: string
  source: IngestSource | { type: SourceType; name: string; id?: null; pipelineId?: string | null; defaultAssigneeId?: string | null }
  payload: unknown
  extraData?: Record<string, string>
}): Promise<IngestResult> {
  return ingestNormalizedLeads({ organizationId, source, leads: normalizePayload(payload), extraData })
}

/** The storing half of ingestLeads, for callers that already know which value is the name, email and phone. */
export async function ingestNormalizedLeads({
  organizationId,
  source,
  leads,
  extraData,
  customValues,
}: {
  organizationId: string
  source: IngestSource | { type: SourceType; name: string; id?: null; pipelineId?: string | null; defaultAssigneeId?: string | null }
  leads: NormalizedLead[]
  extraData?: Record<string, string>
  customValues?: Prisma.InputJsonObject
}): Promise<IngestResult> {
  let created = 0
  let duplicates = 0
  const ids: string[] = []
  // Same entry stage for every lead in this batch — one lookup, not one per lead.
  // Only a source someone deliberately pointed at a pipeline sends its leads
  // there. Otherwise new leads wait in the Leads list, outside every pipeline,
  // until a person chooses where they belong.
  const entryStage = source.pipelineId
    ? await getEntryStageForPipeline(source.pipelineId)
    : null

  for (const lead of leads) {
    const dedupeKey = lead.externalId
      ? `${source.id ?? "none"}:${lead.externalId}`
      : null

    const data = { ...lead.data, ...extraData }

    // Soft duplicate check — dedupeKey above only catches the exact same
    // source+externalId; this catches the same person arriving again
    // through a different source or without an externalId, without
    // blocking the insert. Only checked against still-open leads: a
    // resubmission after the earlier one converted or was lost is a new
    // opportunity, not a duplicate.
    const possibleDuplicateOfId =
      lead.phone || lead.email
        ? (
            await prisma.lead.findFirst({
              where: {
                organizationId,
                // Still open: waiting outside a pipeline counts as open too.
                AND: [{ OR: [{ stageId: null }, { pipelineStage: { isWonStage: false, isLostStage: false } }] }],
                OR: [
                  ...(lead.phone ? [{ phone: lead.phone }] : []),
                  ...(lead.email ? [{ email: lead.email }] : []),
                ],
              },
              orderBy: { receivedAt: "asc" },
              select: { id: true },
            })
          )?.id ?? null
        : null

    // Each insert runs on its own: Postgres aborts a whole transaction after one
    // failed statement, which would break duplicate handling if this were batched.
    try {
      const row = await prisma.lead.create({
        data: {
          organizationId,
          sourceId: source.id ?? null,
          sourceType: source.type,
          sourceName: source.name,
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
          data,
          ...(customValues ? { customValues } : {}),
          dedupeKey,
          possibleDuplicateOfId,
          ...(entryStage
            ? { pipelineId: entryStage.pipelineId, stageId: entryStage.id }
            : {}),
          ...(source.defaultAssigneeId
            ? { assignedToId: source.defaultAssigneeId, assignedAt: new Date() }
            : {}),
        },
      })
      created++
      ids.push(row.id)
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        duplicates++
        continue
      }
      throw err
    }
  }

  // Every new lead gets an owner at once, unless its source already named one. A failure here never affects ingestion:
  // the ownership job picks up anything missed within a minute.
  if (ids.length) await assignUnowned(organizationId, ids).catch((error) => console.error("auto_assign_failed", error))

  // Leads that just arrived may start a journey; a failure here never affects ingestion.
  if (ids.length) {
    await fireJourneyTriggers(ids.map((leadId) => ({ type: "new_lead" as const, organizationId, leadId, sourceId: source.id ?? null, pipelineId: entryStage?.pipelineId ?? null })))
  }

  if (source.id && created > 0) {
    await prisma.leadSource.update({
      where: { id: source.id },
      data: { lastLeadAt: new Date() },
    })
  }

  return { created, duplicates, ids }
}
