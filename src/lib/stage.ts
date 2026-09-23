import "server-only"
import type { LeadStage, MemberRole } from "@prisma/client"
import { prisma } from "@/lib/db"

/** The stage new leads land in on an org's default pipeline. */
export async function getDefaultEntryStage(
  organizationId: string
): Promise<{ id: string; pipelineId: string } | null> {
  return prisma.pipelineStage.findFirst({
    where: { pipeline: { organizationId, isDefault: true }, isEntryStage: true },
    select: { id: true, pipelineId: true },
  })
}

/**
 * Resolves the PipelineStage matching a legacy LeadStage value on a lead's
 * own pipeline, via the stable `legacyStageValue` set at seed time — not by
 * name, so renaming a stage (Sprint 3) never breaks this lookup. Used by the
 * call-log form, whose dropdown still only offers the fixed 7 legacy values;
 * a custom stage an admin added themselves has no legacyStageValue and isn't
 * reachable from that dropdown until it's rewired to show real per-org
 * stages.
 */
export async function resolveStageByLegacyValue(
  pipelineId: string,
  legacyStage: LeadStage
): Promise<{ id: string; pipelineId: string; name: string; isWonStage: boolean } | null> {
  return prisma.pipelineStage.findFirst({
    where: { pipelineId, legacyStageValue: legacyStage },
    select: { id: true, pipelineId: true, name: true, isWonStage: true },
  })
}

type StageForTransition = {
  id: string
  pipelineId: string
  name: string
  isWonStage: boolean
  isLostStage: boolean
  isEntryStage: boolean
  legacyStageValue: LeadStage | null
  roles: { role: MemberRole }[]
}

/**
 * The legacy `stage` enum value to keep in sync on a lead moving to this
 * PipelineStage. Uses the stable seed-time value when there is one (exact,
 * survives renames); otherwise falls back to the stage's flags — imprecise
 * (CONTACTED is the generic "still open" bucket) but keeps old enum-driven
 * reporting and the assignment queue functional for fully custom stages
 * until that reporting is rewritten to read PipelineStage directly.
 */
function deriveLegacyStage(stage: Pick<StageForTransition, "isWonStage" | "isLostStage" | "isEntryStage" | "legacyStageValue">): LeadStage {
  if (stage.legacyStageValue) return stage.legacyStageValue
  if (stage.isWonStage) return "CONVERTED"
  if (stage.isLostStage) return "LOST"
  if (stage.isEntryStage) return "NEW"
  return "CONTACTED"
}

export type StageFeature = "WHATSAPP" | "EMAIL" | "MEETING" | "QUOTATION" | "PAYMENT" | "WEBHOOK"

type StageFlags = {
  allowWhatsApp: boolean
  allowEmail: boolean
  allowMeeting: boolean
  allowQuotation: boolean
  allowPayment: boolean
  allowWebhook: boolean
}

/**
 * The one place every lead-detail action button checks whether it's
 * available in a lead's current stage — components never read a boolean
 * flag directly. `stage: null` (a lead with no stageId yet, e.g. pre-Sprint-2
 * data) fails open: nothing is hidden just because a lead predates pipelines.
 */
export function stageAllows(stage: StageFlags | null, feature: StageFeature): boolean {
  if (!stage) return true
  switch (feature) {
    case "WHATSAPP":
      return stage.allowWhatsApp
    case "EMAIL":
      return stage.allowEmail
    case "MEETING":
      return stage.allowMeeting
    case "QUOTATION":
      return stage.allowQuotation
    case "PAYMENT":
      return stage.allowPayment
    case "WEBHOOK":
      return stage.allowWebhook
  }
}

export type StageTransition = {
  stageId: string
  pipelineId: string
  stageName: string
  stage: LeadStage
  isWonStage: boolean
}

export type StageTransitionResult =
  | { ok: true; transition: StageTransition }
  | { ok: false; message: string }

/**
 * The single place every stage-change path (kanban drag, call logging)
 * resolves a move through: validates the target stage belongs to the org,
 * enforces PipelineStageRole (empty = unrestricted), and derives the legacy
 * enum value to write alongside stageId/pipelineId.
 */
export async function resolveStageTransition(
  organizationId: string,
  toStageId: string,
  actorRole: MemberRole
): Promise<StageTransitionResult> {
  const stage = await prisma.pipelineStage.findFirst({
    where: { id: toStageId, pipeline: { organizationId } },
    include: { roles: { select: { role: true } } },
  })
  if (!stage) return { ok: false, message: "Stage not found" }

  if (stage.roles.length > 0 && !stage.roles.some((r) => r.role === actorRole)) {
    return { ok: false, message: "You don't have permission to move a lead into this stage" }
  }

  return {
    ok: true,
    transition: {
      stageId: stage.id,
      pipelineId: stage.pipelineId,
      stageName: stage.name,
      stage: deriveLegacyStage(stage),
      isWonStage: stage.isWonStage,
    },
  }
}
