import { prisma } from "@/lib/db"
import { isAuthorizedCronRequest } from "@/lib/cron-auth"
import { notify, notifyOrganizationRoles } from "@/lib/notifications"

export const dynamic = "force-dynamic"

/**
 * Meant to run hourly. A lead breaches SLA when it's sat in its current
 * stage longer than that stage's slaHours without being contacted since
 * entering it — checked in JS since it depends on two independent
 * timestamps (stage entry, last contact), not a single column a WHERE
 * clause could express. Fires once per stage entry: slaBreachedAt is set
 * here and only cleared by moveLeadStage on the next move, so a lead
 * doesn't re-notify every hour it stays breached.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  }

  const now = new Date()
  const candidates = await prisma.lead.findMany({
    where: {
      slaBreachedAt: null,
      dormantAt: null,
      pipelineStage: { slaHours: { not: null } },
    },
    select: {
      id: true,
      organizationId: true,
      name: true,
      assignedToId: true,
      lastContactedAt: true,
      receivedAt: true,
      pipelineStage: { select: { name: true, slaHours: true } },
      stageChanges: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
  })

  let breached = 0
  for (const lead of candidates) {
    const slaHours = lead.pipelineStage!.slaHours!
    const stageEnteredAt = lead.stageChanges[0]?.createdAt ?? lead.receivedAt
    const hoursInStage = (now.getTime() - stageEnteredAt.getTime()) / (60 * 60 * 1000)
    const contactedSinceEntry = lead.lastContactedAt !== null && lead.lastContactedAt >= stageEnteredAt
    if (hoursInStage <= slaHours || contactedSinceEntry) continue

    await prisma.$transaction(async (tx) => {
      await tx.lead.update({ where: { id: lead.id }, data: { slaBreachedAt: now } })

      const title = "SLA breached"
      const body = `${lead.name ?? "A lead"} has been in ${lead.pipelineStage!.name} for over ${slaHours}h without contact.`
      const href = `/dashboard/calls/${lead.id}`
      const dedupeKey = `sla-breach:${lead.id}:${stageEnteredAt.toISOString()}`

      if (lead.assignedToId) {
        await notify({
          recipientId: lead.assignedToId,
          organizationId: lead.organizationId,
          type: "SLA_BREACHED",
          priority: "IMPORTANT",
          title,
          body,
          href,
          dedupeKey: `${dedupeKey}:assignee`,
        })
      }
      await notifyOrganizationRoles(tx, lead.organizationId, ["OWNER", "ADMIN"], {
        type: "SLA_BREACHED",
        priority: "IMPORTANT",
        title,
        body,
        href,
        dedupeKey,
      })
    })
    breached++
  }

  return Response.json({ ok: true, checked: candidates.length, breached })
}
