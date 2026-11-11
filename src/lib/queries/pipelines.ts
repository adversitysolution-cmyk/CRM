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
          automationRules: { orderBy: { actionType: "asc" } },
          webhooks: { orderBy: { createdAt: "asc" } },
          handlerTeam: { select: { id: true, name: true } },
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
      requiresQualification: s.requiresQualification,
      slaHours: s.slaHours,
      allowWhatsApp: s.allowWhatsApp,
      allowEmail: s.allowEmail,
      allowMeeting: s.allowMeeting,
      allowQuotation: s.allowQuotation,
      allowPayment: s.allowPayment,
      allowWebhook: s.allowWebhook,
      handlerType: s.handlerType,
      handlerTeam: s.handlerTeam,
      leadCount: s._count.leads,
      automationRules: s.automationRules.map((r) => ({
        id: r.id,
        actionType: r.actionType,
        config: r.config as { subject?: string; body?: string },
        active: r.active,
      })),
      webhooks: s.webhooks.map((w) => ({ id: w.id, url: w.url, active: w.active })),
    })),
  }
}

export async function listTeamsForOrg(organizationId: string) {
  return prisma.team.findMany({
    where: { organizationId, active: true },
    select: { id: true, name: true, _count: { select: { memberships: true } } },
    orderBy: { name: "asc" },
  })
}

/**
 * The kanban board's data: stages as columns, leads grouped by stageId, one
 * query for each rather than one per column (the SSH-tunneled dev DB makes
 * per-round-trip latency real; this pattern matches getTelecallerDashboard
 * and friends elsewhere in the app).
 */
export async function getKanbanBoard(organizationId: string, pipelineId: string) {
  const [pipeline, leads] = await Promise.all([
    prisma.pipeline.findFirst({
      where: { id: pipelineId, organizationId },
      include: { stages: { orderBy: { position: "asc" } } },
    }),
    prisma.lead.findMany({
      relationLoadStrategy: "join",
      where: { organizationId, pipelineId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        value: true,
        sourceName: true,
        receivedAt: true,
        stageId: true,
        assignedTo: { select: { id: true, name: true } },
      },
      orderBy: { receivedAt: "desc" },
    }),
  ])
  if (!pipeline) return null

  const leadsByStage = new Map<string, typeof leads>()
  for (const lead of leads) {
    if (!lead.stageId) continue
    const bucket = leadsByStage.get(lead.stageId)
    if (bucket) bucket.push(lead)
    else leadsByStage.set(lead.stageId, [lead])
  }

  return {
    id: pipeline.id,
    name: pipeline.name,
    columns: pipeline.stages.map((s) => {
      const stageLeads = leadsByStage.get(s.id) ?? []
      return {
        id: s.id,
        name: s.name,
        color: s.color,
        isWonStage: s.isWonStage,
        isLostStage: s.isLostStage,
        totalValue: stageLeads.reduce((sum, l) => sum + Number(l.value ?? 0), 0),
        leads: stageLeads.map((l) => ({
          id: l.id,
          name: l.name,
          email: l.email,
          phone: l.phone,
          value: l.value !== null ? Number(l.value) : null,
          sourceName: l.sourceName,
          receivedAt: l.receivedAt.toISOString(),
          assignedTo: l.assignedTo,
        })),
      }
    }),
  }
}

/** Pipelines with their stages in order, for choosing where to add leads. */
export async function listPipelinesWithStages(organizationId: string) {
  const pipelines = await prisma.pipeline.findMany({
    where: { organizationId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      stages: { orderBy: { position: "asc" }, select: { id: true, name: true, isEntryStage: true } },
    },
  })
  return pipelines
}
