import "server-only"
import { prisma } from "@/lib/db"
import { conditionConfigSchema } from "@/lib/journeys/conditions"
import type { GraphIssue, JourneyGraph } from "@/lib/journeys/graph"

/**
 * Triggers and conditions point at forms, sources, pipelines and stages by id.
 * The browser could send any id, so each one is checked against this workspace.
 */
export async function verifyJourneyReferences(organizationId: string, graph: JourneyGraph): Promise<GraphIssue[]> {
  const forms = new Map<string, string[]>(), sources = new Map<string, string[]>(), pipelines = new Map<string, string[]>(), stages = new Map<string, string[]>()
  const add = (map: Map<string, string[]>, id: string | undefined, nodeId: string) => { if (id) map.set(id, [...(map.get(id) ?? []), nodeId]) }
  for (const node of graph.nodes) {
    const config = node.config as Record<string, unknown>
    if (node.type === "trigger.form") add(forms, config.formId as string | undefined, node.id)
    if (node.type === "trigger.new_lead") {
      for (const id of Array.isArray(config.sourceIds) ? config.sourceIds : []) add(sources, id as string, node.id)
      add(pipelines, config.pipelineId as string | undefined, node.id)
    }
    if (node.type === "trigger.stage") add(stages, config.stageId as string | undefined, node.id)
    if (node.type === "rule.condition") {
      const parsed = conditionConfigSchema.safeParse(config)
      if (!parsed.success) continue
      for (const rule of parsed.data.rules) {
        if (rule.field === "stage") for (const id of rule.values) add(stages, id, node.id)
        if (rule.field === "source") for (const id of rule.values) add(sources, id, node.id)
      }
    }
  }
  const [okForms, okSources, okPipelines, okStages] = await Promise.all([
    forms.size ? prisma.leadForm.findMany({ where: { organizationId, deletedAt: null, id: { in: [...forms.keys()] } }, select: { id: true } }) : [],
    sources.size ? prisma.leadSource.findMany({ where: { organizationId, id: { in: [...sources.keys()] } }, select: { id: true } }) : [],
    pipelines.size ? prisma.pipeline.findMany({ where: { organizationId, id: { in: [...pipelines.keys()] } }, select: { id: true } }) : [],
    stages.size ? prisma.pipelineStage.findMany({ where: { pipeline: { organizationId }, id: { in: [...stages.keys()] } }, select: { id: true } }) : [],
  ])
  const issues: GraphIssue[] = []
  const missing = (map: Map<string, string[]>, ok: { id: string }[], message: string) => {
    const found = new Set(ok.map((row) => row.id))
    const flagged = new Set<string>()
    for (const [id, nodeIds] of map) if (!found.has(id)) for (const nodeId of nodeIds) if (!flagged.has(nodeId)) { flagged.add(nodeId); issues.push({ nodeId, message }) }
  }
  missing(forms, okForms, "The chosen form no longer exists. Choose another")
  missing(sources, okSources, "A chosen lead source no longer exists. Update the selection")
  missing(pipelines, okPipelines, "The chosen pipeline no longer exists. Choose another")
  missing(stages, okStages, "A chosen pipeline stage no longer exists. Update the selection")
  return issues
}
