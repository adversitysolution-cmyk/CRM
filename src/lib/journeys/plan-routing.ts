import "server-only"
import { prisma } from "@/lib/db"
import { logLeadEvent } from "@/lib/lead-events"
import { enrollLeads } from "@/lib/journeys/enroll"
import { parseStoredGraph } from "@/lib/journeys/graph"
import { choosePlan } from "@/lib/journeys/plan-pick"
import { planSchedule } from "@/lib/journeys/plan-schedule"

const ACTIVE_STATES = ["ACTIVE", "WAITING", "ON_HOLD"] as const

export type PlanPurposeFilter = "FOLLOW_UP" | "NURTURE" | "AFTER_SALES" | "ANY"

/** Live plans in the order they are tried. Follow-up plans are for new leads, nurture plans for leads who did not buy; "ANY" lists both. */
export async function loadLivePlans(organizationId: string, purpose: PlanPurposeFilter = "FOLLOW_UP") {
  return prisma.journey.findMany({
    where: { organizationId, isPlan: true, status: "ACTIVE", activeVersionId: { not: null }, ...(purpose === "ANY" ? {} : { planPurpose: purpose }) },
    orderBy: [{ planPriority: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, planPurpose: true, planMatch: true, planPriority: true, createdAt: true, activeVersion: { select: { id: true, graph: true } } },
  })
}

/**
 * Gives each new lead the one follow-up plan whose rules fit it. A lead already in a plan keeps it: it is in at most one at a time.
 * Never throws, because a lead being saved must succeed whatever happens here.
 */
export async function routeLeadsToPlans(organizationId: string, leadIds: string[], purpose: "FOLLOW_UP" | "NURTURE" | "AFTER_SALES" = "FOLLOW_UP"): Promise<number> {
  const afterSales = purpose === "AFTER_SALES"
  if (!leadIds.length) return 0
  try {
    const plans = (await loadLivePlans(organizationId, purpose)).filter((plan) => plan.activeVersion)
    if (!plans.length) return 0
    const busy = new Set((await prisma.journeyEnrollment.findMany({ where: { organizationId, leadId: { in: leadIds }, status: { in: [...ACTIVE_STATES] }, journey: { isPlan: true, ...(afterSales ? { planPurpose: "AFTER_SALES" } : {}) } }, select: { leadId: true } })).map((row) => row.leadId))
    const leads = await prisma.lead.findMany({
      where: { organizationId, id: { in: leadIds.filter((id) => !busy.has(id)) } },
      select: { id: true, stageId: true, pipelineId: true, barrier: true, sourceId: true, assignedToId: true, phone: true, email: true, value: true, data: true, interests: { select: { productId: true } }, sales: { select: { productId: true } } },
    })
    const byPlan = new Map<string, string[]>()
    for (const lead of leads) {
      const plan = choosePlan(plans.map((item) => ({ ...item, priority: item.planPriority, match: item.planMatch })), {
        lead: { stageId: lead.stageId, sourceId: lead.sourceId, pipelineId: lead.pipelineId, barrier: lead.barrier, assignedToId: lead.assignedToId, phone: lead.phone, email: lead.email, value: lead.value ? Number(lead.value) : null, data: lead.data },
        clicked: false,
        interestProductIds: lead.interests.map((row) => row.productId),
        purchasedProductIds: lead.sales.map((row) => row.productId),
      })
      if (plan) byPlan.set(plan.id, [...(byPlan.get(plan.id) ?? []), lead.id])
    }
    let started = 0
    for (const [planId, ids] of byPlan) {
      const plan = plans.find((item) => item.id === planId)!
      const version = plan.activeVersion!
      const graph = parseStoredGraph(version.graph)
      const result = await enrollLeads({ organizationId, journeyId: plan.id, versionId: version.id, graph, leadIds: ids, repeat: afterSales })
      started += result.enrolled
      if (result.enrolled > 0) {
        const joined = await prisma.journeyEnrollment.findMany({ where: { journeyId: plan.id, leadId: { in: ids }, status: { in: [...ACTIVE_STATES] } }, select: { leadId: true } })
        const days = planSchedule(graph).days
        for (const { leadId } of joined) await logLeadEvent({ organizationId, leadId, type: "PLAN_STARTED", summary: `Started the ${purpose === "NURTURE" ? "nurture" : purpose === "AFTER_SALES" ? "after-sales" : "follow-up"} plan “${plan.name}” (${days} day${days === 1 ? "" : "s"})` })
      }
    }
    return started
  } catch (error) {
    console.error(JSON.stringify({ event: "plan_routing_failed", error: error instanceof Error ? error.message : "unknown" }))
    return 0
  }
}

/**
 * A follow-up plan has finished and the lead did not buy: put them on a nurture plan, if the company has one that fits, so they keep
 * hearing from you, lightly, over the next weeks. Does nothing for someone who bought, was lost, is inactive, or is already on a plan.
 */
export async function startNurtureAfter(enrollmentId: string): Promise<number> {
  try {
    const enrollment = await prisma.journeyEnrollment.findUnique({ where: { id: enrollmentId }, select: { status: true, organizationId: true, leadId: true, journey: { select: { isPlan: true, planPurpose: true } } } })
    if (!enrollment || enrollment.status !== "COMPLETED" || !enrollment.journey.isPlan || enrollment.journey.planPurpose !== "FOLLOW_UP") return 0
    const lead = await prisma.lead.findFirst({
      where: { id: enrollment.leadId, organizationId: enrollment.organizationId, dormantAt: null, OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } }] },
      select: { id: true },
    })
    if (!lead) return 0
    return await routeLeadsToPlans(enrollment.organizationId, [lead.id], "NURTURE")
  } catch (error) {
    console.error(JSON.stringify({ event: "nurture_start_failed", error: error instanceof Error ? error.message : "unknown" }))
    return 0
  }
}
