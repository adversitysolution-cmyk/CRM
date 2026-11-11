import "server-only"
import type { Prisma, PrismaClient } from "@prisma/client"
import { prisma } from "@/lib/db"

type Client = PrismaClient | Prisma.TransactionClient

export type LeadEventType = "ASSIGNED" | "REASSIGNED" | "UNOWNED" | "AFTER_HOURS_REPLY" | "REPLY_OVERDUE" | "REPLIED" | "LINK_VIEWED" | "AUTOMATION_HELD" | "AUTOMATION_RESUMED" | "AUTOMATION_STOPPED" | "CALL_TASK" | "PLAN_STARTED" | "PLAN_ADJUSTED" | "BARRIER_SET" | "LEAD_DORMANT" | "LEAD_WOKE_UP" | "PURCHASE" | "SITE_VISIT" | "OPTED_OUT" | "OPTED_IN" | "CALL_STARTED" | "INTEREST"

/** Writes one line on a lead's timeline. A failure here must never undo the thing that happened, so callers outside a transaction can ignore it. */
export async function logLeadEvent(input: { organizationId: string; leadId: string; type: LeadEventType; summary: string; actorId?: string | null; ownerId?: string | null; minutes?: number | null }, client: Client = prisma) {
  await client.leadEvent.create({ data: { organizationId: input.organizationId, leadId: input.leadId, type: input.type, summary: input.summary.slice(0, 300), actorId: input.actorId ?? null, ownerId: input.ownerId ?? null, minutes: input.minutes ?? null } })
}
