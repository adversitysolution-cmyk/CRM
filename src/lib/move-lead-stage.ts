import "server-only"
import type { MemberRole, Prisma } from "@prisma/client"
import { deriveLegacyStage } from "@/lib/stage"

export class StageMoveError extends Error {}

/** Lock before reading the lead so concurrent moves cannot write stale history or assignments. */
export async function moveLeadStage(tx: Prisma.TransactionClient, input: {
  organizationId: string; actorId: string; actorRole: MemberRole; leadId: string; toStageId: string
}) {
  await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${input.organizationId} FOR UPDATE`
  const lead = await tx.lead.findFirst({
    where: { id: input.leadId, organizationId: input.organizationId },
    include: { pipelineStage: true },
  })
  if (!lead || (!["OWNER", "ADMIN"].includes(input.actorRole) && lead.assignedToId !== input.actorId)) {
    throw new StageMoveError("Lead not found or not assigned to you")
  }
  const stage = await tx.pipelineStage.findFirst({
    where: { id: input.toStageId, pipeline: { organizationId: input.organizationId } }, include: { roles: true },
  })
  if (!stage || (lead.pipelineId && stage.pipelineId !== lead.pipelineId)) throw new StageMoveError("Choose a stage in this lead's pipeline")
  if (lead.stageId === stage.id) return { lead, stageChangeId: null }
  if (stage.roles.length && !stage.roles.some(r => r.role === input.actorRole)) throw new StageMoveError("You don't have permission to move a lead into this stage")

  // Per-stage auto-handoff: a stage with a configured defaultAssignee always
  // reassigns to that one specific person on entry — never a pool, never
  // round-robin, just whoever an admin picked for this stage. Skipped
  // (leaves current assignment untouched) if that person is no longer an
  // active member, so a deactivated account can't silently swallow leads.
  let assigneeUpdate: { assignedToId: string; assignedAt: Date } | Record<string, never> = {}
  if (stage.defaultAssigneeId) {
    const stillActive = await tx.membership.findFirst({
      where: { userId: stage.defaultAssigneeId, organizationId: input.organizationId, user: { active: true } },
    })
    if (stillActive) assigneeUpdate = { assignedToId: stage.defaultAssigneeId, assignedAt: new Date() }
  }

  await tx.lead.update({ where: { id: lead.id }, data: {
    stageId: stage.id, pipelineId: stage.pipelineId, stage: deriveLegacyStage(stage),
    convertedAt: stage.isWonStage ? new Date() : null,
    ...assigneeUpdate,
  } })
  const stageChange = await tx.leadStageChange.create({ data: {
    organizationId: input.organizationId, leadId: lead.id, changedById: input.actorId,
    fromStageName: lead.pipelineStage?.name ?? null, toStageName: stage.name,
  } })
  const updated = await tx.lead.findUniqueOrThrow({ where: { id: lead.id } })
  return { lead: updated, stageChangeId: stageChange.id }
}
