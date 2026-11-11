import { prisma } from "@/lib/db"
import { isAuthorizedCronRequest } from "@/lib/cron-auth"
import { moveLeadStage, StageMoveError } from "@/lib/move-lead-stage"
import { dispatchStageEntryAutomations } from "@/lib/automation-dispatch"

export const dynamic = "force-dynamic"

/**
 * Meant to run once a day. A won lead whose reconnectAt has passed
 * automatically re-enters its pipeline's entry stage — with a note giving
 * the telecaller context ("won customer, last order ₹X") so it doesn't land
 * as a cold lead. Acts as the org's OWNER since this has no human actor;
 * moveLeadStage clears reconnectAt itself (it's only set on won-stage
 * entry), so a re-entered lead won't be picked up again until it's won
 * again.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  }

  const now = new Date()
  const dueLeads = await prisma.lead.findMany({
    where: { reconnectAt: { lte: now }, pipelineStage: { isWonStage: true } },
    select: {
      id: true,
      organizationId: true,
      pipelineId: true,
      name: true,
      value: true,
      quotations: { orderBy: { createdAt: "desc" }, take: 1, select: { number: true } },
    },
  })

  const ownerCache = new Map<string, string | null>()
  async function getOwnerId(organizationId: string) {
    if (ownerCache.has(organizationId)) return ownerCache.get(organizationId)!
    const owner = await prisma.membership.findFirst({
      where: { organizationId, role: "OWNER", user: { active: true } },
      select: { userId: true },
    })
    ownerCache.set(organizationId, owner?.userId ?? null)
    return owner?.userId ?? null
  }

  let reconnected = 0
  let skipped = 0

  for (const lead of dueLeads) {
    const ownerId = await getOwnerId(lead.organizationId)
    if (!ownerId || !lead.pipelineId) {
      skipped++
      continue
    }

    const entryStage = await prisma.pipelineStage.findFirst({
      where: { pipelineId: lead.pipelineId, isEntryStage: true },
      select: { id: true },
    })
    if (!entryStage) {
      skipped++
      continue
    }

    try {
      const { stageChangeId, lead: moved } = await prisma.$transaction(async (tx) => {
        const result = await moveLeadStage(tx, {
          organizationId: lead.organizationId,
          actorId: ownerId,
          actorRole: "OWNER",
          leadId: lead.id,
          toStageId: entryStage.id,
        })
        const valueText = lead.value !== null ? `₹${Number(lead.value).toLocaleString("en-IN")}` : "an unrecorded amount"
        const quotationText = lead.quotations[0] ? ` (${lead.quotations[0].number})` : ""
        await tx.leadNote.create({
          data: {
            leadId: lead.id,
            organizationId: lead.organizationId,
            authorId: ownerId,
            body: `Won customer reconnect: last order ${valueText}${quotationText}. Re-entering the pipeline for repeat business, not a cold lead.`,
          },
        })
        return result
      })
      if (stageChangeId && moved.stageId) {
        await dispatchStageEntryAutomations({
          organizationId: lead.organizationId,
          leadId: lead.id,
          stageId: moved.stageId,
          leadStageChangeId: stageChangeId,
          actorId: ownerId,
        })
      }
      reconnected++
    } catch (err) {
      if (!(err instanceof StageMoveError)) throw err
      skipped++
    }
  }

  return Response.json({ ok: true, checked: dueLeads.length, reconnected, skipped })
}
