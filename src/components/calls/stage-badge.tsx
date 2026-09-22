import { STAGE_LABEL, STAGE_STYLE } from "@/lib/lead-stage"

export function StageBadge({ stage }: { stage: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${STAGE_STYLE[stage] ?? STAGE_STYLE.NEW}`}
    >
      {STAGE_LABEL[stage] ?? stage}
    </span>
  )
}
