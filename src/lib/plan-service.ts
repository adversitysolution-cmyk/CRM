import "server-only"
import type { Organization, Plan, PlanDefinition, PlanVersion } from "@prisma/client"
import { prisma } from "@/lib/db"
import { entitlementsFromVersion, fallbackEntitlements, hasFeature, type Entitlements } from "@/lib/entitlements"

type OrganizationWithPlan = Pick<Organization, "plan"> & { planVersion?: (PlanVersion & { plan: PlanDefinition }) | null }

/** What this client's plan includes right now. Reads the version they are pinned to, never a code constant. */
export function entitlementsOf(organization: OrganizationWithPlan): Entitlements {
  const version = organization.planVersion
  if (version?.plan) return entitlementsFromVersion(version.plan, version)
  return fallbackEntitlements(organization.plan)
}

export type PlanSummary = { id: string; key: string; name: string; isCustom: boolean; baseTier: Plan; entitlements: Entitlements }

/** Every plan that can be sold, with its latest version, cheapest first. Custom plans are included only when asked for. */
export async function loadPlans({ includeCustom = false, includeArchived = false }: { includeCustom?: boolean; includeArchived?: boolean } = {}): Promise<PlanSummary[]> {
  const plans = await prisma.planDefinition.findMany({
    where: { ...(includeCustom ? {} : { isCustom: false }), ...(includeArchived ? {} : { archivedAt: null }) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  })
  return plans.flatMap((plan) => {
    const latest = plan.versions[0]
    return latest ? [{ id: plan.id, key: plan.key, name: plan.name, isCustom: plan.isCustom, baseTier: plan.baseTier, entitlements: entitlementsFromVersion(plan, latest) }] : []
  })
}

/** The lowest listed plan that includes a feature, for "Included in Pro and above" notes. */
export async function minimumPlanName(feature: string): Promise<string | null> {
  const plans = await loadPlans()
  return plans.find((plan) => hasFeature(plan.entitlements, feature))?.name ?? null
}

/** Names of the lowest plan for each feature, in one pass. */
export async function minimumPlanNames(features: readonly string[]): Promise<Record<string, string>> {
  const plans = await loadPlans()
  const out: Record<string, string> = {}
  for (const feature of features) {
    const match = plans.find((plan) => hasFeature(plan.entitlements, feature))
    if (match) out[feature] = match.name
  }
  return out
}
