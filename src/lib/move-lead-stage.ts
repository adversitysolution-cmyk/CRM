import "server-only"
import type { MemberRole, Prisma } from "@prisma/client"
import { deriveLegacyStage } from "@/lib/stage"

export class StageMoveError extends Error {}

async function chooseTeamMember(tx: Prisma.TransactionClient, organizationId: string, teamId: string) {
  const memberships = await tx.teamMembership.findMany({
    where: {
      teamId,
      team: { organizationId, active: true },
      membership: { organizationId, role: "MEMBER", user: { active: true } },
    },
    select: { membership: { select: { userId: true, user: { select: { name: true } } } } },
  })
  if (memberships.length === 0) return null

  const userIds = memberships.map((row) => row.membership.userId)
  const openLeads = await tx.lead.findMany({
    where: {
      organizationId,
      assignedToId: { in: userIds },
      OR: [
        { pipelineStage: { isWonStage: false, isLostStage: false } },
        { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } },
      ],
    },
    select: { assignedToId: true, assignedAt: true },
  })
  const workload = new Map(userIds.map((id) => [id, { count: 0, lastAssignedAt: 0 }]))
  for (const item of openLeads) {
    if (!item.assignedToId) continue
    const current = workload.get(item.assignedToId)
    if (!current) continue
    current.count += 1
    current.lastAssignedAt = Math.max(current.lastAssignedAt, item.assignedAt?.getTime() ?? 0)
  }
  return memberships.map((row) => ({
    userId: row.membership.userId,
    name: row.membership.user.name,
    ...workload.get(row.membership.userId)!,
  })).sort((a, b) => a.count - b.count || a.lastAssignedAt - b.lastAssignedAt || a.userId.localeCompare(b.userId))[0]
}

/** Lock before reading the lead so concurrent moves cannot write stale history or assignments. */
export async function moveLeadStage(tx: Prisma.TransactionClient, input: {
  organizationId: string; actorId: string; actorRole: MemberRole; leadId: string; toStageId: string
}) {
  await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${input.organizationId} FOR UPDATE`
  const lead = await tx.lead.findFirst({
    where: { id: input.leadId, organizationId: input.organizationId },
    include: { pipelineStage: true, assignedTo: { select: { id: true, name: true } } },
  })
  if (!lead || (!["OWNER", "ADMIN"].includes(input.actorRole) && lead.assignedToId !== input.actorId)) {
    throw new StageMoveError("Lead not found or not assigned to you")
  }
  const stage = await tx.pipelineStage.findFirst({
    where: { id: input.toStageId, pipeline: { organizationId: input.organizationId } },
    include: { handlerTeam: { select: { id: true, name: true } } },
  })
  if (!stage || (lead.pipelineId && stage.pipelineId !== lead.pipelineId)) throw new StageMoveError("Choose a stage in this lead's pipeline")
  if (lead.stageId === stage.id) return {
    lead,
    stageChangeId: null,
    handoff: {
      ownershipTransferred: false,
      toStageName: stage.name,
      toAssigneeName: lead.assignedTo?.name ?? null,
      teamName: stage.handlerTeam?.name ?? null,
    },
  }
  let assignedToId = lead.assignedToId
  let assignedAt = lead.assignedAt
  let assigneeName = lead.assignedTo?.name ?? null
  let assignmentTeamName: string | null = null

  if (stage.handlerType === "TELECALLER") {
    const currentTelecaller = assignedToId ? await tx.membership.findFirst({
      where: { organizationId: input.organizationId, userId: assignedToId, role: "TELECALLER", user: { active: true } },
      select: { userId: true },
    }) : null
    if (!currentTelecaller) {
      assignedToId = null
      assignedAt = null
      assigneeName = null
    }
  } else if (stage.handlerType === "TEAM") {
    if (!stage.handlerTeam) throw new StageMoveError("This stage needs an active team before leads can enter it")
    assignmentTeamName = stage.handlerTeam.name
    const currentInTeam = assignedToId ? await tx.teamMembership.findFirst({
      where: { teamId: stage.handlerTeam.id, membership: { organizationId: input.organizationId, userId: assignedToId, role: "MEMBER", user: { active: true } } },
      select: { id: true },
    }) : null
    if (!currentInTeam) {
      const selected = await chooseTeamMember(tx, input.organizationId, stage.handlerTeam.id)
      if (!selected) throw new StageMoveError(`${stage.handlerTeam.name} has no active members to receive this lead`)
      assignedToId = selected.userId
      assignedAt = new Date()
      assigneeName = selected.name
    }
  }

  const updated = await tx.lead.update({ where: { id: lead.id }, data: {
    stageId: stage.id, pipelineId: stage.pipelineId, stage: deriveLegacyStage(stage),
    convertedAt: stage.isWonStage ? new Date() : null, assignedToId, assignedAt,
  } })
  const stageChange = await tx.leadStageChange.create({ data: {
    organizationId: input.organizationId, leadId: lead.id, changedById: input.actorId,
    fromStageName: lead.pipelineStage?.name ?? null, toStageName: stage.name,
    fromAssigneeName: lead.assignedTo?.name ?? null, toAssigneeName: assigneeName, assignmentTeamName,
  } })
  return {
    lead: updated,
    stageChangeId: stageChange.id,
    handoff: {
      ownershipTransferred: lead.assignedToId !== assignedToId,
      toStageName: stage.name,
      toAssigneeName: assigneeName,
      teamName: assignmentTeamName,
    },
  }
}
