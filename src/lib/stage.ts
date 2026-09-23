import "server-only"
import type { LeadStage } from "@prisma/client"
import { prisma } from "@/lib/db"
import { STAGE_LABEL } from "@/lib/lead-stage"

/**
 * Resolves the PipelineStage that corresponds to a legacy LeadStage enum
 * value on an org's default pipeline, by name. This is a bridge, not a
 * permanent mechanism: it only works because the default pipeline's stage
 * names are seeded to exactly match STAGE_LABEL (see ensureDefaultPipeline).
 * Once Sprint 3 lets an admin rename/delete/add stages, this lookup stops
 * being reliable and every write path here needs to move to storing a
 * stageId directly instead of re-deriving one from the enum on every call.
 */
export async function resolveDefaultPipelineStage(
  organizationId: string,
  legacyStage: LeadStage
): Promise<{ id: string; pipelineId: string } | null> {
  return prisma.pipelineStage.findFirst({
    where: { pipeline: { organizationId, isDefault: true }, name: STAGE_LABEL[legacyStage] },
    select: { id: true, pipelineId: true },
  })
}

/** The stage new leads land in on an org's default pipeline. */
export async function getDefaultEntryStage(
  organizationId: string
): Promise<{ id: string; pipelineId: string } | null> {
  return prisma.pipelineStage.findFirst({
    where: { pipeline: { organizationId, isDefault: true }, isEntryStage: true },
    select: { id: true, pipelineId: true },
  })
}
