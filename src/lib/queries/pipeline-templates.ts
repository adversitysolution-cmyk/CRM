import "server-only"
import { prisma } from "@/lib/db"
import { BUILT_IN_TEMPLATES, templateStagesSchema, type PipelineTemplateDef } from "@/lib/pipeline-templates"

/** This workspace's own saved templates, newest first. A template whose stages no longer validate is left out. */
export async function listCustomTemplates(organizationId: string): Promise<PipelineTemplateDef[]> {
  const rows = await prisma.pipelineTemplate.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, description: true, stages: true } })
  return rows.flatMap((row) => {
    const stages = templateStagesSchema.safeParse(row.stages)
    return stages.success ? [{ id: `custom:${row.id}`, builtIn: false, name: row.name, description: row.description, stages: stages.data }] : []
  })
}

/** Everything a pipeline can be started from: the workspace's own templates first, then the built-in ones. */
export async function listAllTemplates(organizationId: string): Promise<PipelineTemplateDef[]> {
  return [...(await listCustomTemplates(organizationId)), ...BUILT_IN_TEMPLATES]
}
