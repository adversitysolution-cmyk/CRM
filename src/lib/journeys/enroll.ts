import "server-only"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { nodeTypeDef, type JourneyGraph } from "@/lib/journeys/graph"
import { reachable } from "@/lib/journeys/whatsapp-rules"
import { checkPhone, countryForTimeZone } from "@/lib/phone"

const validEmail = z.string().trim().email().max(254)

/**
 * Puts leads into a journey at its trigger. A lead can be in a journey only
 * once (database-enforced), unless `repeat` is set: then a lead whose earlier run has ended starts a fresh run (a repeat purchase). A lead is let in when at least one of the channels
 * the journey uses (email, WhatsApp) can reach them; the rest are skipped.
 */
export async function enrollLeads(params: { organizationId: string; journeyId: string; versionId: string; graph: JourneyGraph; leadIds: string[]; repeat?: boolean }) {
  const trigger = params.graph.nodes.find((node) => nodeTypeDef(node.type)?.category === "trigger")
  if (!trigger) throw new Error("This journey has no trigger")
  const uses = { email: params.graph.nodes.some((node) => node.type === "action.email"), whatsapp: params.graph.nodes.some((node) => node.type === "action.whatsapp") }
  const timezone = uses.whatsapp ? (await prisma.organization.findUnique({ where: { id: params.organizationId }, select: { timezone: true } }))?.timezone ?? "UTC" : "UTC"
  const country = countryForTimeZone(timezone)
  const ids = [...new Set(params.leadIds)]
  let enrolled = 0, skippedNoEmail = 0
  for (let i = 0; i < ids.length; i += 500) {
    const leads = await prisma.lead.findMany({
      where: { organizationId: params.organizationId, id: { in: ids.slice(i, i + 500) } },
      select: { id: true, email: true, phone: true },
    })
    const eligible = leads.filter((lead) => reachable({ hasEmail: validEmail.safeParse(lead.email ?? "").success, hasPhone: !!lead.phone && checkPhone(lead.phone, country).ok }, uses))
    skippedNoEmail += leads.length - eligible.length
    const cycles = new Map<string, number>()
    let candidates = eligible
    if (params.repeat && eligible.length) {
      const earlier = await prisma.journeyEnrollment.findMany({ where: { journeyId: params.journeyId, leadId: { in: eligible.map((lead) => lead.id) } }, select: { leadId: true, cycle: true, status: true } })
      const running = new Set(earlier.filter((row) => row.status === "ACTIVE" || row.status === "WAITING" || row.status === "ON_HOLD").map((row) => row.leadId))
      for (const row of earlier) cycles.set(row.leadId, Math.max(cycles.get(row.leadId) ?? 0, row.cycle))
      candidates = eligible.filter((lead) => !running.has(lead.id))
    }
    const result = await prisma.journeyEnrollment.createMany({
      data: candidates.map((lead) => ({
        organizationId: params.organizationId, journeyId: params.journeyId, versionId: params.versionId,
        leadId: lead.id, currentNodeId: trigger.id, nextRunAt: new Date(), cycle: (cycles.get(lead.id) ?? 0) + 1,
      })),
      skipDuplicates: true,
    })
    enrolled += result.count
  }
  return { enrolled, skippedNoEmail, alreadyEnrolled: ids.length - enrolled - skippedNoEmail }
}
