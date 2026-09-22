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
