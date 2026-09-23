import "server-only"
import { prisma } from "@/lib/db"

export async function listPipelinesForOrg(organizationId: string) {
  const pipelines = await prisma.pipeline.findMany({
    relationLoadStrategy: "join",
    where: { organizationId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      _count: { select: { stages: true, leads: true } },
    },
  })

  return pipelines.map((p) => ({
    id: p.id,
    name: p.name,
    isDefault: p.isDefault,
    createdAt: p.createdAt,
    stageCount: p._count.stages,
    leadCount: p._count.leads,
  }))
}

export async function getPipelineDetail(organizationId: string, pipelineId: string) {
  const pipeline = await prisma.pipeline.findFirst({
    relationLoadStrategy: "join",
    where: { id: pipelineId, organizationId },
    include: {
      stages: {
        orderBy: { position: "asc" },
        include: {
          roles: { select: { role: true } },
          _count: { select: { leads: true } },
        },
      },
    },
  })
  if (!pipeline) return null

  return {
    id: pipeline.id,
    name: pipeline.name,
    isDefault: pipeline.isDefault,
    stages: pipeline.stages.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      position: s.position,
      isEntryStage: s.isEntryStage,
      isWonStage: s.isWonStage,
      isLostStage: s.isLostStage,
      roles: s.roles.map((r) => r.role),
      leadCount: s._count.leads,
    })),
  }
}
