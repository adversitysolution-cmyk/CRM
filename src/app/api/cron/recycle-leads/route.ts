import { prisma } from "@/lib/db"
import { isAuthorizedCronRequest } from "@/lib/cron-auth"
import { moveLeadStage, StageMoveError } from "@/lib/move-lead-stage"
import { dispatchStageEntryAutomations } from "@/lib/automation-dispatch"

export const dynamic = "force-dynamic"

const LOST_REASON_LABEL: Record<string, string> = {
  BUDGET: "budget",
  TIMING: "bad timing",
  COMPETITOR: "went with a competitor",
  UNRESPONSIVE: "unresponsive",
  NOT_QUALIFIED: "not qualified",
  OTHER: "other",
}

/**
 * Mirrors reconnect-leads for the lost side: once a lost lead's recycleAt
 * has passed, it automatically re-enters its pipeline's entry stage for a
 * second attempt — with a note giving the telecaller the original lost
 * reason, so it doesn't read as a cold lead. Acts as the org's OWNER; the
 * destination (entry) stage is never itself a lost stage, so moveLeadStage
 * doesn't require a new lostReason for this move, and it clears recycleAt
 * on the way out, so a re-entered lead won't be picked up again until it's
 * lost again.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  }

  const now = new Date()
  const dueLeads = await prisma.lead.findMany({
    where: { recycleAt: { lte: now }, pipelineStage: { isLostStage: true } },
    select: {
      id: true,
      organizationId: true,
      pipelineId: true,
      lostReason: true,
      lostReasonNote: true,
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

  let recycled = 0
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
        const reasonText = lead.lostReason ? LOST_REASON_LABEL[lead.lostReason] : "unrecorded"
        const noteText = lead.lostReasonNote ? ` — ${lead.lostReasonNote}` : ""
        await tx.leadNote.create({
          data: {
            leadId: lead.id,
            organizationId: lead.organizationId,
            authorId: ownerId,
            body: `Second attempt: previously lost (${reasonText})${noteText}. Re-entering the pipeline, not a fresh cold lead.`,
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
      recycled++
    } catch (err) {
      if (!(err instanceof StageMoveError)) throw err
      skipped++
    }
  }

  return Response.json({ ok: true, checked: dueLeads.length, recycled, skipped })
}
