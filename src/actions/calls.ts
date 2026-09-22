"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { generateCallScript } from "@/lib/ai-script"
import { assignAllUnassignedLeads } from "@/lib/assignment"
import type { ActionResult } from "@/actions/auth"
import type { CallOutcome, LeadStage } from "@prisma/client"

async function getOwnedLead(organizationId: string, leadId: string, userId: string, role: string) {
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId } })
  if (!lead) return null
  const canManageAll = role === "OWNER" || role === "ADMIN"
  if (!canManageAll && lead.assignedToId !== userId) return null
  return lead
}

const logCallSchema = z.object({
  leadId: z.string().min(1),
  outcome: z.enum([
    "CONNECTED",
    "NOT_ANSWERED",
    "BUSY",
    "SWITCHED_OFF",
    "WRONG_NUMBER",
    "CALLBACK_REQUESTED",
    "CONVERTED",
    "NOT_INTERESTED",
  ]),
  stageAfter: z.enum(["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP", "CONVERTED", "NOT_INTERESTED", "LOST"]),
  notes: z.string().trim().max(4000).optional(),
  nextFollowUpAt: z.string().optional(),
  durationSec: z.coerce.number().int().min(0).max(36000).optional(),
})

export async function logCall(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()

  const parsed = logCallSchema.safeParse({
    leadId: formData.get("leadId"),
    outcome: formData.get("outcome"),
    stageAfter: formData.get("stageAfter"),
    notes: formData.get("notes") || undefined,
    nextFollowUpAt: formData.get("nextFollowUpAt") || undefined,
    durationSec: formData.get("durationSec") || undefined,
  })
  if (!parsed.success) {
    return { ok: false, message: "Please fill in the call outcome and resulting stage." }
  }

  const lead = await getOwnedLead(organization.id, parsed.data.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Lead not found or not assigned to you" }

  const nextFollowUpAt = parsed.data.nextFollowUpAt ? new Date(parsed.data.nextFollowUpAt) : null
  const now = new Date()

  await prisma.$transaction([
    prisma.callLog.create({
      data: {
        leadId: lead.id,
        organizationId: organization.id,
        calledById: user.id,
        outcome: parsed.data.outcome as CallOutcome,
        notes: parsed.data.notes ?? null,
        stageAfter: parsed.data.stageAfter as LeadStage,
        nextFollowUpAt,
        durationSec: parsed.data.durationSec ?? null,
      },
    }),
    prisma.lead.update({
      where: { id: lead.id },
      data: {
        stage: parsed.data.stageAfter as LeadStage,
        lastContactedAt: now,
        nextFollowUpAt,
        convertedAt: parsed.data.stageAfter === "CONVERTED" ? now : lead.convertedAt,
      },
    }),
  ])

  revalidatePath(`/dashboard/calls/${lead.id}`)
  revalidatePath("/dashboard/calls")
  return { ok: true }
}

export type GenerateScriptResult = ActionResult<{ script: string }>

export async function generateScriptForLead(leadId: string): Promise<GenerateScriptResult> {
  const { organization, user, membership } = await requireOrg()

  const lead = await getOwnedLead(organization.id, leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Lead not found or not assigned to you" }

  const recentCalls = await prisma.callLog.findMany({
    where: { leadId },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { notes: true },
  })

  const script = await generateCallScript({
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    sourceName: lead.sourceName,
    sourceType: lead.sourceType,
    stage: lead.stage,
    data: lead.data as Record<string, unknown>,
    organizationName: organization.name,
    companyType: organization.companyType,
    recentNotes: recentCalls.map((c) => c.notes).filter((n): n is string => Boolean(n)),
  })

  await prisma.lead.update({
    where: { id: leadId },
    data: { aiScript: script, aiScriptAt: new Date() },
  })

  revalidatePath(`/dashboard/calls/${leadId}`)
  return { ok: true, data: { script } }
}

const reassignSchema = z.object({
  leadId: z.string().min(1),
  assignedToId: z.string().min(1),
})

export async function reassignLead(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    return { ok: false, message: "Only owners and admins can reassign leads" }
  }

  const parsed = reassignSchema.safeParse({
    leadId: formData.get("leadId"),
    assignedToId: formData.get("assignedToId"),
  })
  if (!parsed.success) return { ok: false, message: "Invalid request" }

  const [lead, telecaller] = await Promise.all([
    prisma.lead.findFirst({ where: { id: parsed.data.leadId, organizationId: organization.id } }),
    prisma.membership.findFirst({
      where: { userId: parsed.data.assignedToId, organizationId: organization.id, role: "TELECALLER" },
    }),
  ])
  if (!lead || !telecaller) return { ok: false, message: "Lead or telecaller not found" }

  await prisma.lead.update({
    where: { id: lead.id },
    data: { assignedToId: telecaller.userId, assignedAt: new Date() },
  })

  revalidatePath(`/dashboard/calls/${lead.id}`)
  revalidatePath("/dashboard/calls")
  return { ok: true }
}

export type AssignUnassignedResult = ActionResult<{ assigned: number }>

/**
 * Backfills leads that came in before any telecaller existed (or before
 * this feature was added) — assignment normally only happens at ingest
 * time, so these are otherwise stuck unassigned forever.
 */
export async function assignUnassignedLeads(): Promise<AssignUnassignedResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    return { ok: false, message: "Only owners and admins can bulk-assign leads" }
  }

  const result = await assignAllUnassignedLeads(organization.id)

  revalidatePath("/dashboard/calls")
  revalidatePath("/dashboard/calls/reports")
  return { ok: true, data: result }
}
