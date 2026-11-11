import "server-only"
import { prisma } from "@/lib/db"
import { logLeadEvent } from "@/lib/lead-events"
import { notify } from "@/lib/notifications"
import { sendWhatsAppText } from "@/lib/whatsapp/service"
import { fillCompany, START_CONFIRMATION, STOP_CONFIRMATION, type ReplyKind } from "@/lib/whatsapp/opt-out-rules"

type Input = { organizationId: string; accountId: string; phone: string; leadId: string | null; name: string | null }

async function recipientsFor(organizationId: string, leadId: string | null) {
  const owner = leadId ? (await prisma.lead.findUnique({ where: { id: leadId }, select: { assignedToId: true } }))?.assignedToId : null
  if (owner) return [owner]
  return (await prisma.membership.findMany({ where: { organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })).map((row) => row.userId)
}

/**
 * The customer wrote STOP. From now on nothing but a reply to their own message may go to them on WhatsApp: journeys, campaigns and alerts
 * all check this. They get one confirmation, their owner is told, and the lead's timeline records it. Safe to call twice: only the first counts.
 */
export async function applyStopReply(input: Input): Promise<boolean> {
  const changed = await prisma.whatsAppContact.updateMany({ where: { organizationId: input.organizationId, phone: input.phone, optOutAt: null }, data: { optOutAt: new Date(), optOutSource: "reply" } })
  if (changed.count === 0) return false
  const company = (await prisma.organization.findUnique({ where: { id: input.organizationId }, select: { name: true } }))?.name ?? "us"
  await sendWhatsAppText({ organizationId: input.organizationId, accountId: input.accountId, to: input.phone, text: fillCompany(STOP_CONFIRMATION, company), leadId: input.leadId, sentById: null }).catch(() => undefined)
  if (input.leadId) {
    await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "OPTED_OUT", summary: "Asked us to stop WhatsApp messages. No offers or automatic messages will go to them" })
    const day = new Date().toISOString().slice(0, 10)
    await Promise.all((await recipientsFor(input.organizationId, input.leadId)).map((recipientId) => notify({
      recipientId,
      organizationId: input.organizationId,
      type: "WHATSAPP_OPT_OUT",
      priority: "NORMAL",
      title: `${input.name ?? "A customer"} asked us to stop`,
      body: "They replied STOP. They will not get offers or automatic WhatsApp messages. Call or email them if you need to reach them.",
      href: `/dashboard/calls/${input.leadId}`,
      dedupeKey: `wa-opt-out:${input.organizationId}:${input.phone}:${day}:${recipientId}`,
    })))
  }
  return true
}

/** The customer wrote START after stopping: they have agreed again. */
export async function applyStartReply(input: Input): Promise<boolean> {
  const changed = await prisma.whatsAppContact.updateMany({ where: { organizationId: input.organizationId, phone: input.phone, optOutAt: { not: null } }, data: { optOutAt: null, optOutSource: null, optInAt: new Date(), optInSource: "replied START" } })
  if (changed.count === 0) return false
  const company = (await prisma.organization.findUnique({ where: { id: input.organizationId }, select: { name: true } }))?.name ?? "us"
  await sendWhatsAppText({ organizationId: input.organizationId, accountId: input.accountId, to: input.phone, text: fillCompany(START_CONFIRMATION, company), leadId: input.leadId, sentById: null }).catch(() => undefined)
  if (input.leadId) await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "OPTED_IN", summary: "Replied START: WhatsApp messages are allowed again" })
  return true
}

export async function handleReply(kind: ReplyKind, input: Input): Promise<boolean> {
  if (kind === "stop") { await applyStopReply(input); return true }
  if (kind === "start") { await applyStartReply(input); return true }
  return false
}
