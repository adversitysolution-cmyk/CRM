import "server-only"
import { prisma } from "@/lib/db"
import { parseStoredGraph } from "@/lib/journeys/graph"
import { planSchedule } from "@/lib/journeys/plan-schedule"
import { summarisePlanOutcomes, type PlanOutcomes } from "@/lib/journeys/plan-outcomes"
import { describePlanMatch } from "@/lib/journeys/conditions"

export type PlanListItem = {
  id: string
  name: string
  description: string | null
  status: "DRAFT" | "ACTIVE" | "PAUSED"
  templateKey: string | null
  purpose: "FOLLOW_UP" | "NURTURE" | "AFTER_SALES"
  priority: number
  rulesText: string
  match: unknown
  hasRules: boolean
  days: number
  steps: number
  outcomes: PlanOutcomes
}

export type PlanLookups = {
  sources: { id: string; name: string }[]
  pipelines: { id: string; name: string }[]
  stages: { id: string; name: string; pipelineName: string }[]
  products: { id: string; name: string }[]
}

/** Every follow-up plan with how long it is, who it is for, and how it is doing, in the order they are tried. */
export async function listFollowUpPlans(organizationId: string): Promise<{ plans: PlanListItem[]; lookups: PlanLookups }> {
  const [journeys, sources, pipelines, stages, products] = await Promise.all([
    prisma.journey.findMany({
      where: { organizationId, isPlan: true, status: { not: "ARCHIVED" } },
      orderBy: [{ planPriority: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, description: true, status: true, planKey: true, planPurpose: true, planPriority: true, planMatch: true, draftGraph: true, activeVersion: { select: { graph: true } } },
    }),
    prisma.leadSource.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.pipeline.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.pipelineStage.findMany({ where: { pipeline: { organizationId } }, orderBy: [{ pipelineId: "asc" }, { position: "asc" }], select: { id: true, name: true, pipeline: { select: { name: true } } } }),
    prisma.product.findMany({ where: { organizationId, deletedAt: null }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true } }),
  ])
  const enrollments = journeys.length
    ? await prisma.journeyEnrollment.findMany({ where: { organizationId, journeyId: { in: journeys.map((journey) => journey.id) } }, select: { journeyId: true, status: true, enrolledAt: true, lead: { select: { convertedAt: true } } }, take: 50_000 })
    : []
  const names = {
    stages: new Map(stages.map((stage) => [stage.id, `${stage.name} (${stage.pipeline.name})`])),
    sources: new Map(sources.map((source) => [source.id, source.name])),
    pipelines: new Map(pipelines.map((pipeline) => [pipeline.id, pipeline.name])),
    products: new Map(products.map((product) => [product.id, product.name])),
  }
  const plans = journeys.map((journey): PlanListItem => {
    // A live plan is measured by what it actually does; a draft by what is being built.
    const schedule = planSchedule(parseStoredGraph(journey.activeVersion?.graph ?? journey.draftGraph))
    const rows = enrollments.filter((row) => row.journeyId === journey.id).map((row) => ({ status: row.status, enrolledAt: row.enrolledAt, boughtAt: row.lead.convertedAt }))
    const match = journey.planMatch
    return {
      id: journey.id,
      name: journey.name,
      description: journey.description,
      status: journey.status as PlanListItem["status"],
      templateKey: journey.planKey,
      purpose: journey.planPurpose === "NURTURE" || journey.planPurpose === "AFTER_SALES" ? journey.planPurpose : "FOLLOW_UP",
      priority: journey.planPriority,
      rulesText: describePlanMatch(match, names),
      match,
      hasRules: typeof match === "object" && match !== null && Array.isArray((match as { rules?: unknown }).rules) && ((match as { rules: unknown[] }).rules.length > 0),
      days: schedule.days,
      steps: schedule.steps.length,
      outcomes: summarisePlanOutcomes(rows),
    }
  })
  return {
    plans,
    lookups: { sources, pipelines, stages: stages.map((stage) => ({ id: stage.id, name: stage.name, pipelineName: stage.pipeline.name })), products },
  }
}
