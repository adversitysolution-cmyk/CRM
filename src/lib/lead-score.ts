import type { SourceType } from "@prisma/client"
import type { LeadHealth } from "@/lib/lead-health"

/**
 * Paid-intent sources (someone filled a form specifically to be contacted)
 * score higher than a generic webhook drop or the raw API, which could be
 * anything from a real inquiry to a batch import.
 */
const SOURCE_WEIGHT: Record<SourceType, number> = {
  META_LEAD_ADS: 8,
  GOOGLE_ADS: 8,
  GOOGLE_FORMS: 5,
  MICROSOFT_FORMS: 5,
  WEBHOOK: 3,
  FORM: 5,
  MEETING: 8,
  API: 0,
  MANUAL: 3,
  IMPORT: 1,
  WHATSAPP: 7,
}

const HEALTH_ADJUSTMENT: Record<LeadHealth, number> = {
  HOT: 10,
  WARM: 5,
  COLD: 0,
  STALE: -10,
}

function valueScore(value: number | null): number {
  if (value === null) return 0
  if (value >= 1_000_000) return 20
  if (value >= 100_000) return 12
  if (value >= 10_000) return 6
  if (value > 0) return 2
  return 0
}

/**
 * 0–100, computed at read time from data already loaded for the queue/detail
 * page (same tradeoff as classifyLeadHealth — no stored column to keep
 * fresh). Deliberately simple and explainable: base + a few additive
 * factors, not a black-box model. Kept identical wherever it's shown (call
 * queue, lead detail) so "the score" never means two different things.
 */
export function computeLeadScore(input: {
  value: number | null
  sourceType: SourceType
  isQualified: boolean
  health: LeadHealth
}): number {
  const raw =
    40 +
    (input.isQualified ? 25 : 0) +
    valueScore(input.value) +
    SOURCE_WEIGHT[input.sourceType] +
    HEALTH_ADJUSTMENT[input.health]

  return Math.max(0, Math.min(100, raw))
}
