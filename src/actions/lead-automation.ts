"use server"

import { revalidatePath } from "next/cache"
import { authoriseLead } from "@/lib/whatsapp/lead-send"
import { resumeLeadAutomation, stopLeadAutomation } from "@/lib/journeys/hold"
import type { ActionResult } from "@/actions/auth"

/** Lets the automatic messages carry on for a lead. The person it is assigned to, or an owner or admin, can do this. */
export async function resumeAutomation(leadId: string): Promise<ActionResult<{ resumed: number }>> {
  const auth = await authoriseLead(leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  const resumed = await resumeLeadAutomation({ organizationId: auth.organization.id, leadId, actorId: auth.user.id })
  revalidatePath(`/dashboard/calls/${leadId}`)
  revalidatePath("/dashboard/today")
  return resumed ? { ok: true, data: { resumed } } : { ok: false, message: "Nothing was on hold" }
}

/** Takes the lead out of every automatic journey for good. */
export async function stopAutomation(leadId: string): Promise<ActionResult<{ stopped: number }>> {
  const auth = await authoriseLead(leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  const stopped = await stopLeadAutomation({ organizationId: auth.organization.id, leadId, actorId: auth.user.id })
  revalidatePath(`/dashboard/calls/${leadId}`)
  revalidatePath("/dashboard/today")
  return stopped ? { ok: true, data: { stopped } } : { ok: false, message: "No automatic messages were running" }
}
