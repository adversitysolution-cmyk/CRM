import { planMatches, type ConditionContext } from "@/lib/journeys/conditions"

export type PlanCandidate = { id: string; priority: number; createdAt: Date; match: unknown }

/**
 * The plan a lead gets: plans are tried in order (lowest priority number first, older first on a tie) and the first whose
 * rules match wins. A plan with no rules matches everyone, so it works as the default when placed last. Null when no plan fits.
 */
export function choosePlan<T extends PlanCandidate>(plans: T[], context: ConditionContext): T | null {
  const ordered = [...plans].sort((a, b) => a.priority - b.priority || a.createdAt.getTime() - b.createdAt.getTime())
  return ordered.find((plan) => planMatches(plan.match, context)) ?? null
}
