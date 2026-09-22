import "server-only"
import { prisma } from "@/lib/db"

const OPEN_STAGES = ["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP"] as const

/**
 * Assigns a freshly ingested lead to the org's least-loaded active
 * telecaller (fewest open leads currently in their queue). Best-effort: if
 * the org has no telecallers yet, the lead is simply left unassigned for a
 * human to pick up manually. Never throws — a failure here must not break
 * lead ingestion.
 */
export async function autoAssignLead(organizationId: string, leadId: string): Promise<void> {
  try {
    const telecallers = await prisma.membership.findMany({
      where: { organizationId, role: "TELECALLER", user: { active: true } },
      select: { userId: true },
    })
    if (telecallers.length === 0) return

    const loadCounts = await prisma.lead.groupBy({
      by: ["assignedToId"],
      where: {
        organizationId,
        assignedToId: { in: telecallers.map((t) => t.userId) },
        stage: { in: [...OPEN_STAGES] },
      },
      _count: { _all: true },
    })
    const loadByUser = new Map(loadCounts.map((row) => [row.assignedToId, row._count._all]))

    let chosen = telecallers[0].userId
    let lowest = loadByUser.get(chosen) ?? 0
    for (const { userId } of telecallers) {
      const count = loadByUser.get(userId) ?? 0
      if (count < lowest) {
        chosen = userId
        lowest = count
      }
    }

    await prisma.lead.update({
      where: { id: leadId },
      data: { assignedToId: chosen, assignedAt: new Date() },
    })
  } catch (err) {
    console.error(
      JSON.stringify({ event: "lead_auto_assign_failed", leadId, error: err instanceof Error ? err.message : "unknown" })
    )
  }
}

/**
 * Assigns every currently-unassigned lead in the org (leads that came in
 * before any telecaller existed, or before this feature was added) across
 * the active telecallers, load-balanced the same way as new leads. Computes
 * the whole assignment plan in memory and writes it in a handful of
 * updateMany calls (one per telecaller) instead of one round trip per lead,
 * since each round trip to this DB costs real latency.
 */
export async function assignAllUnassignedLeads(organizationId: string): Promise<{ assigned: number }> {
  const telecallers = await prisma.membership.findMany({
    where: { organizationId, role: "TELECALLER", user: { active: true } },
    select: { userId: true },
  })
  if (telecallers.length === 0) return { assigned: 0 }

  const [unassignedLeads, loadCounts] = await Promise.all([
    prisma.lead.findMany({
      where: { organizationId, assignedToId: null },
      select: { id: true },
      orderBy: { receivedAt: "asc" },
    }),
    prisma.lead.groupBy({
      by: ["assignedToId"],
      where: {
        organizationId,
        assignedToId: { in: telecallers.map((t) => t.userId) },
        stage: { in: [...OPEN_STAGES] },
      },
      _count: { _all: true },
    }),
  ])
  if (unassignedLeads.length === 0) return { assigned: 0 }

  const loadByUser = new Map<string, number>(telecallers.map((t) => [t.userId, 0]))
  for (const row of loadCounts) {
    if (row.assignedToId) loadByUser.set(row.assignedToId, row._count._all)
  }

  const plan = new Map<string, string[]>()
  for (const lead of unassignedLeads) {
    let chosen = telecallers[0].userId
    let lowest = loadByUser.get(chosen) ?? 0
    for (const { userId } of telecallers) {
      const count = loadByUser.get(userId) ?? 0
      if (count < lowest) {
        chosen = userId
        lowest = count
      }
    }
    loadByUser.set(chosen, lowest + 1)
    if (!plan.has(chosen)) plan.set(chosen, [])
    plan.get(chosen)!.push(lead.id)
  }

  const now = new Date()
  await prisma.$transaction(
    [...plan.entries()].map(([userId, leadIds]) =>
      prisma.lead.updateMany({
        where: { id: { in: leadIds } },
        data: { assignedToId: userId, assignedAt: now },
      })
    )
  )

  return { assigned: unassignedLeads.length }
}
