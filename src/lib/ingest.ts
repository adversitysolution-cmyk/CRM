import { Prisma, type LeadSource, type SourceType } from "@prisma/client"
import { prisma } from "@/lib/db"
import { normalizePayload } from "@/lib/normalize"
import { getDefaultEntryStage, getEntryStageForPipeline } from "@/lib/stage"

export type IngestSource = Pick<LeadSource, "id" | "organizationId" | "type" | "name" | "pipelineId">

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
  source: IngestSource | { type: SourceType; name: string; id?: null; pipelineId?: null }
  payload: unknown
  extraData?: Record<string, string>
}): Promise<IngestResult> {
  const leads = normalizePayload(payload)

  let created = 0
  let duplicates = 0
  const ids: string[] = []
  // Same entry stage for every lead in this batch — one lookup, not one per lead.
  // A source with its own pipelineId sends its leads there; no pipelineId
  // (not yet configured, or the token-less public API) falls back to the
  // org's default pipeline, same as before this field existed.
  const entryStage = source.pipelineId
    ? await getEntryStageForPipeline(source.pipelineId)
    : await getDefaultEntryStage(organizationId)

  for (const lead of leads) {
    const dedupeKey = lead.externalId
      ? `${source.id ?? "none"}:${lead.externalId}`
      : null

    const data = { ...lead.data, ...extraData }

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
          dedupeKey,
          ...(entryStage
            ? { pipelineId: entryStage.pipelineId, stageId: entryStage.id }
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

  if (source.id && created > 0) {
    await prisma.leadSource.update({
      where: { id: source.id },
      data: { lastLeadAt: new Date() },
    })
  }

  return { created, duplicates, ids }
}
