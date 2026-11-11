"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { authoriseLead } from "@/lib/whatsapp/lead-send"
import { logLeadEvent } from "@/lib/lead-events"
import { BARRIER_KEYS, barrierLabel } from "@/lib/stock-alert-whatsapp"
import type { ActionResult } from "@/actions/auth"

const schema = z.object({ leadId: z.string().min(1).max(64), barrier: z.string().max(20).nullable() })

/** Records what a person who has not bought says is holding them back, or clears it. The person it is assigned to, or an owner or admin, can do this. */
export async function setLeadBarrier(leadId: string, barrier: string | null): Promise<ActionResult> {
  const parsed = schema.safeParse({ leadId, barrier })
  if (!parsed.success || (parsed.data.barrier !== null && !BARRIER_KEYS.includes(parsed.data.barrier))) return { ok: false, message: "Choose one of the reasons" }
  const auth = await authoriseLead(parsed.data.leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  if (auth.lead.barrier === parsed.data.barrier) return { ok: true }
  await prisma.lead.update({ where: { id: auth.lead.id }, data: { barrier: parsed.data.barrier, barrierAt: parsed.data.barrier ? new Date() : null } })
  await logLeadEvent({ organizationId: auth.organization.id, leadId: auth.lead.id, type: "BARRIER_SET", actorId: auth.user.id, summary: parsed.data.barrier ? `Holding back: ${barrierLabel(parsed.data.barrier)?.toLowerCase()}` : "Cleared what was holding them back" })
  revalidatePath(`/dashboard/calls/${auth.lead.id}`)
  revalidatePath("/dashboard/operations")
  return { ok: true }
}
