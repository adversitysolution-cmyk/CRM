"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { wakeLead } from "@/lib/dormant"
import { assignUnowned } from "@/lib/lead-assignment"
import { switchPlan } from "@/lib/journeys/plan-adjust"
import type { ActionResult } from "@/actions/auth"

const MAX_AT_ONCE = 100
const schema = z.object({ leadIds: z.array(z.string().min(1).max(64)).min(1, "Choose at least one lead").max(MAX_AT_ONCE, `Choose up to ${MAX_AT_ONCE} at a time`), planId: z.string().min(1).max(64).nullable() })

/**
 * Brings inactive leads back. Each one becomes active, gets an owner if it had none, and is due for a call right away so it shows
 * on its owner's Today list. Optionally each is also started on a plan (a nurture or follow-up plan), which is the win-back message.
 * Owners and admins only.
 */
export async function reactivateLeads(leadIds: string[], planId: string | null = null): Promise<ActionResult<{ reactivated: number; planStarted: number; planSkipped: number }>> {
  const { organization, user, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can reactivate leads" }
  const parsed = schema.safeParse({ leadIds, planId })
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Choose the leads again" }
  if (parsed.data.planId) {
    const plan = await prisma.journey.findFirst({ where: { id: parsed.data.planId, organizationId: organization.id, isPlan: true, status: "ACTIVE", activeVersionId: { not: null } }, select: { id: true } })
    if (!plan) return { ok: false, message: "That plan is not live" }
  }
  const leads = await prisma.lead.findMany({ where: { id: { in: parsed.data.leadIds }, organizationId: organization.id, dormantAt: { not: null } }, select: { id: true } })
  let reactivated = 0
  let planStarted = 0
  let planSkipped = 0
  const now = new Date()
  for (const lead of leads) {
    if (!(await wakeLead({ organizationId: organization.id, leadId: lead.id, reason: "manual", actorId: user.id }))) continue
    reactivated++
    // Due now, so it appears on its owner's list instead of waiting to be noticed. A call already planned for later is kept.
    await prisma.lead.updateMany({ where: { id: lead.id, OR: [{ nextFollowUpAt: null }, { nextFollowUpAt: { lt: now } }] }, data: { nextFollowUpAt: now } })
    if (parsed.data.planId) {
      const result = await switchPlan({ organizationId: organization.id, leadId: lead.id, toJourneyId: parsed.data.planId, actorId: user.id })
      if (result.ok) planStarted++
      else planSkipped++
    }
  }
  await assignUnowned(organization.id, leads.map((lead) => lead.id)).catch(() => undefined)
  revalidatePath("/dashboard/inactive")
  revalidatePath("/dashboard/today")
  revalidatePath("/dashboard/leads")
  return { ok: true, data: { reactivated, planStarted, planSkipped } }
}
