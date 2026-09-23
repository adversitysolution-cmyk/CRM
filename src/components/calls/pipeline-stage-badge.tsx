import { StageBadge } from "@/components/calls/stage-badge"

/**
 * Shows a lead's actual PipelineStage (name + color, whatever an admin
 * configured for that pipeline) when it has one — falls back to the fixed
 * legacy StageBadge only for a lead that predates pipelines entirely
 * (stageId null). Use this everywhere a lead's stage is displayed instead
 * of StageBadge directly, so a custom pipeline's own stage names actually
 * show up rather than a generic 7-value label.
 */
export function PipelineStageBadge({
  stage,
  legacyStage,
}: {
  stage: { name: string; color: string } | null
  legacyStage: string
}) {
  if (!stage) return <StageBadge stage={legacyStage} />
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: stage.color }} />
      {stage.name}
    </span>
  )
}
