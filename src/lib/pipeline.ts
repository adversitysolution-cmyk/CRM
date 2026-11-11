import "server-only"
import type { Prisma } from "@prisma/client"
import { LEAD_STAGES, STAGE_LABEL } from "@/lib/lead-stage"

type TxClient = Prisma.TransactionClient

const STAGE_COLORS: Record<string, string> = {
  NEW: "#6B7280",
  ATTEMPTED: "#D97706",
  CONTACTED: "#2563EB",
  FOLLOW_UP: "#7C3AED",
  CONVERTED: "#059669",
  NOT_INTERESTED: "#6B7280",
  LOST: "#DC2626",
}

/**
 * Seeds every new org with one default pipeline whose stages mirror the
 * fixed LeadStage enum 1:1 (same names, same order) — so nothing about the
 * existing call queue, funnel reports, or telecaller dashboards changes
 * until an admin actually customizes their stages in Sprint 3's pipeline
 * settings UI. Call inside the same transaction that creates the org.
 */
export async function ensureDefaultPipeline(tx: TxClient, organizationId: string) {
  const pipeline = await tx.pipeline.create({
    data: { organizationId, name: "Sales Pipeline", isDefault: true },
  })

  const stages = await Promise.all(
    LEAD_STAGES.map((stage, index) =>
      tx.pipelineStage.create({
        data: {
          pipelineId: pipeline.id,
          name: STAGE_LABEL[stage],
          color: STAGE_COLORS[stage],
          position: index,
          isEntryStage: stage === "NEW",
          isWonStage: stage === "CONVERTED",
          isLostStage: stage === "LOST" || stage === "NOT_INTERESTED",
          legacyStageValue: stage,
          handlerType: stage === "CONVERTED" || stage === "NOT_INTERESTED" || stage === "LOST"
            ? "KEEP_CURRENT"
            : "TELECALLER",
        },
      })
    )
  )

  const stageIdByLegacyValue = new Map(
    stages.map((s, i) => [LEAD_STAGES[i], s.id] as const)
  )

  return { pipeline, stageIdByLegacyValue }
}
