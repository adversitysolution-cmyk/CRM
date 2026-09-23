import "server-only"
import type { Prisma } from "@prisma/client"

/** Caller holds the organization row lock for the entire stage-change transaction. */
export async function assignOnStageEntry(tx: Prisma.TransactionClient, organizationId: string, leadId: string, stageId: string) {
  const rule = await tx.assignmentRule.findUnique({ where: { pipelineStageId: stageId } })
  if (!rule) return
  const candidates = await tx.membership.findMany({
    where: {
      organizationId, user: { active: true },
      ...(rule.type === "SPECIFIC_USER" ? { userId: rule.targetUserId ?? "" } : { role: rule.targetRole ?? "TELECALLER" }),
    },
    orderBy: { userId: "asc" }, select: { userId: true },
  })
  // A disabled/deleted target must not strand the lead or block the move.
  if (!candidates.length) return
  let chosen = candidates[0].userId
  if (rule.type === "ROLE_ROUND_ROBIN") {
    const previous = candidates.findIndex(c => c.userId === rule.lastAssignedUserId)
    chosen = candidates[(previous + 1) % candidates.length].userId
  } else if (rule.type === "LEAST_LOADED") {
    const loads = await tx.lead.groupBy({
      by: ["assignedToId"],
      where: {
        organizationId, id: { not: leadId }, assignedToId: { in: candidates.map(c => c.userId) },
        OR: [
          { pipelineStage: { isWonStage: false, isLostStage: false } },
          { stageId: null, stage: { in: ["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP"] } },
        ],
      }, _count: { _all: true },
    })
    const counts = new Map(loads.map(l => [l.assignedToId, l._count._all]))
    chosen = candidates.reduce((best, c) => (counts.get(c.userId) ?? 0) < (counts.get(best.userId) ?? 0) ? c : best).userId
  }
  await tx.lead.update({ where: { id: leadId }, data: { assignedToId: chosen, assignedAt: new Date() } })
  await tx.assignmentRule.update({ where: { id: rule.id }, data: { lastAssignedUserId: chosen } })
}
