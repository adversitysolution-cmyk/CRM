import type { Plan } from "@prisma/client"
import { fallbackEntitlements, hasFeature, type Entitlements } from "@/lib/entitlements"

export type StageFeature = "WHATSAPP" | "EMAIL" | "MEETING" | "QUOTATION" | "PAYMENT" | "WEBHOOK"

/**
 * Which stage-level actions each plan may have switched on at all —
 * independent of what an org's PipelineStage rows already have toggled.
 * stageAllows() (src/lib/stage.ts) intersects the two, so a plan downgrade
 * takes effect immediately without a migration touching stored flags.
 */
const PLAN_FEATURES: Record<Plan, ReadonlySet<StageFeature>> = {
  BASIC: new Set(["WHATSAPP", "EMAIL"]),
  PRO: new Set(["WHATSAPP", "EMAIL", "MEETING", "QUOTATION"]),
  ENTERPRISE: new Set(["WHATSAPP", "EMAIL", "MEETING", "QUOTATION", "PAYMENT", "WEBHOOK"]),
}

export const PLAN_LABEL: Record<Plan, string> = {
  BASIC: "Basic",
  PRO: "Pro",
  ENTERPRISE: "Enterprise",
}

/** Whether a plan includes a lead action. Takes a client's resolved plan (or, for old callers, the original enum value). */
export function planAllows(plan: Plan | Entitlements, feature: StageFeature): boolean {
  if (typeof plan === "string") return hasFeature(fallbackEntitlements(plan), feature)
  return hasFeature(plan, feature)
}

export function planFeatures(plan: Plan): StageFeature[] {
  return [...PLAN_FEATURES[plan]]
}

/** The lowest plan that includes a feature, for upsell copy ("Included in Pro and above"). */
export function minimumPlanFor(feature: StageFeature): Plan {
  if (PLAN_FEATURES.BASIC.has(feature)) return "BASIC"
  if (PLAN_FEATURES.PRO.has(feature)) return "PRO"
  return "ENTERPRISE"
}
