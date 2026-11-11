import type { TemplateStage } from "@/lib/pipeline-templates"

/** The stages of a pipeline or template as a row of small coloured chips, in order. */
export function StageStrip({ stages, max = 8 }: { stages: TemplateStage[]; max?: number }) {
  const shown = stages.slice(0, max)
  return (
    <ol className="flex flex-wrap items-center gap-1" aria-label="Stages in order">
      {shown.map((stage, index) => (
        <li key={`${stage.name}-${index}`} className="flex items-center gap-1 rounded-md bg-[#F3F6FF] px-1.5 py-0.5 text-[10px] font-medium text-neutral-700">
          <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: stage.color }} aria-hidden="true" />
          {stage.name}
          {stage.kind === "WON" && <span className="font-bold text-emerald-700">· won</span>}
          {stage.kind === "LOST" && <span className="font-bold text-red-700">· lost</span>}
        </li>
      ))}
      {stages.length > shown.length && <li className="text-[10px] text-neutral-500">+{stages.length - shown.length} more</li>}
    </ol>
  )
}
