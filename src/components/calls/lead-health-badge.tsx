import { HEALTH_LABEL, type LeadHealth } from "@/lib/lead-health"

const HEALTH_STYLE: Record<LeadHealth, string> = {
  HOT: "border-red-200 bg-red-50 text-red-700",
  WARM: "border-amber-200 bg-amber-50 text-amber-700",
  COLD: "border-blue-200 bg-blue-50 text-blue-700",
  STALE: "border-neutral-300 bg-neutral-100 text-neutral-600",
}

/** Priority-ranked health tag (see src/lib/lead-health.ts) — the reason shows on hover so a telecaller can trust why a lead jumped the queue. */
export function LeadHealthBadge({ health, reason }: { health: LeadHealth; reason?: string }) {
  return (
    <span
      title={reason ?? HEALTH_LABEL[health]}
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${HEALTH_STYLE[health]}`}
    >
      {HEALTH_LABEL[health]}
    </span>
  )
}
