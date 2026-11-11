"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { authoriseLead } from "@/lib/whatsapp/lead-send"
import { shiftNextStep, skipStep, switchPlan } from "@/lib/journeys/plan-adjust"
import type { ActionResult } from "@/actions/auth"

const idPair = z.object({ leadId: z.string().min(1).max(64), enrollmentId: z.string().min(1).max(64) })

async function allowed(leadId: string) {
  const auth = await authoriseLead(leadId)
  if (!auth) return null
  revalidatePath(`/dashboard/calls/${leadId}`)
  revalidatePath("/dashboard/today")
  return auth
}

/** Moves a lead's next plan step earlier or later. The person it is assigned to, or an owner or admin, can do this. */
export async function shiftPlanStep(leadId: string, enrollmentId: string, days: number): Promise<ActionResult> {
  const parsed = idPair.safeParse({ leadId, enrollmentId })
  if (!parsed.success) return { ok: false, message: "Invalid request" }
  const auth = await allowed(parsed.data.leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  const result = await shiftNextStep({ organizationId: auth.organization.id, leadId: parsed.data.leadId, enrollmentId: parsed.data.enrollmentId, days, actorId: auth.user.id })
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}

export async function skipPlanStep(leadId: string, enrollmentId: string): Promise<ActionResult> {
  const parsed = idPair.safeParse({ leadId, enrollmentId })
  if (!parsed.success) return { ok: false, message: "Invalid request" }
  const auth = await allowed(parsed.data.leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  const result = await skipStep({ organizationId: auth.organization.id, leadId: parsed.data.leadId, enrollmentId: parsed.data.enrollmentId, actorId: auth.user.id })
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}

/** Starts the lead on a chosen plan, or moves it from the plan it is on to this one. */
export async function changeLeadPlan(leadId: string, journeyId: string): Promise<ActionResult<{ message: string }>> {
  const parsed = z.object({ leadId: z.string().min(1).max(64), journeyId: z.string().min(1).max(64) }).safeParse({ leadId, journeyId })
  if (!parsed.success) return { ok: false, message: "Choose a plan" }
  const auth = await allowed(parsed.data.leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  const result = await switchPlan({ organizationId: auth.organization.id, leadId: parsed.data.leadId, toJourneyId: parsed.data.journeyId, actorId: auth.user.id })
  return result.ok ? { ok: true, data: { message: result.message } } : { ok: false, message: result.message }
}
