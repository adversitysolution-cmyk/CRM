import "server-only"
import { prisma } from "@/lib/db"
import { enrollLeads } from "@/lib/journeys/enroll"
import { nodeTypeDef, parseStoredGraph } from "@/lib/journeys/graph"
import { triggerMatches, type TriggerEvent } from "@/lib/journeys/trigger-match"
import { routeLeadsToPlans } from "@/lib/journeys/plan-routing"

/**
 * Starts live journeys for leads that just did something (arrived, submitted a
 * form, entered a stage). It never throws: the caller is a lead being saved or
 * moved, and that must succeed whatever happens here. A lead can enter a
 * journey only once, so repeat events are harmless.
 */
export async function fireJourneyTriggers(events: TriggerEvent[]): Promise<number> {
  if (!events.length) return 0
  try {
    const byOrg = new Map<string, TriggerEvent[]>()
    for (const event of events) byOrg.set(event.organizationId, [...(byOrg.get(event.organizationId) ?? []), event])
    let enrolled = 0
    for (const [organizationId, orgEvents] of byOrg) {
      // Only live journeys react; paused and draft ones never auto-enroll.
      const journeys = await prisma.journey.findMany({
        where: { organizationId, status: "ACTIVE", activeVersionId: { not: null } },
        select: { id: true, isPlan: true, activeVersion: { select: { id: true, graph: true } } },
      })
      for (const journey of journeys) {
        // Follow-up plans are not started by their own trigger: the plan rules pick exactly one plan for a new lead (below).
        if (journey.isPlan || !journey.activeVersion) continue
        const graph = parseStoredGraph(journey.activeVersion.graph)
        const trigger = graph.nodes.find((node) => nodeTypeDef(node.type)?.category === "trigger")
        if (!trigger || trigger.type === "trigger.leads") continue
        const leadIds = [...new Set(orgEvents.filter((event) => triggerMatches(trigger, event)).map((event) => event.leadId))]
        if (!leadIds.length) continue
        const result = await enrollLeads({ organizationId, journeyId: journey.id, versionId: journey.activeVersion.id, graph, leadIds })
        enrolled += result.enrolled
      }
      enrolled += await routeLeadsToPlans(organizationId, [...new Set(orgEvents.filter((event) => event.type === "new_lead").map((event) => event.leadId))])
    }
    return enrolled
  } catch (error) {
    console.error(JSON.stringify({ event: "journey_trigger_failed", error: error instanceof Error ? error.message : "unknown" }))
    return 0
  }
}
