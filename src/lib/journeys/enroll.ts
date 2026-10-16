import "server-only"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { nodeTypeDef, type JourneyGraph } from "@/lib/journeys/graph"

const validEmail = z.string().trim().email().max(254)

/**
 * Puts leads into a journey at its trigger. A lead can be in a journey only
 * once (database-enforced), and leads without a usable email are skipped when
 * the journey sends email.
 */
export async function enrollLeads(params: { organizationId: string; journeyId: string; versionId: string; graph: JourneyGraph; leadIds: string[] }) {
  const trigger = params.graph.nodes.find((node) => nodeTypeDef(node.type)?.category === "trigger")
  if (!trigger) throw new Error("This journey has no trigger")
  const needsEmail = params.graph.nodes.some((node) => node.type === "action.email")
  const ids = [...new Set(params.leadIds)]
  let enrolled = 0, skippedNoEmail = 0
  for (let i = 0; i < ids.length; i += 500) {
    const leads = await prisma.lead.findMany({
      where: { organizationId: params.organizationId, id: { in: ids.slice(i, i + 500) } },
      select: { id: true, email: true },
    })
    const eligible = leads.filter((lead) => !needsEmail || validEmail.safeParse(lead.email ?? "").success)
    skippedNoEmail += leads.length - eligible.length
    const result = await prisma.journeyEnrollment.createMany({
      data: eligible.map((lead) => ({
        organizationId: params.organizationId, journeyId: params.journeyId, versionId: params.versionId,
        leadId: lead.id, currentNodeId: trigger.id, nextRunAt: new Date(),
      })),
      skipDuplicates: true,
    })
    enrolled += result.count
  }
  return { enrolled, skippedNoEmail, alreadyEnrolled: ids.length - enrolled - skippedNoEmail }
}
