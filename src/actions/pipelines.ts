"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { moveLeadStage, StageMoveError } from "@/lib/move-lead-stage"
import { dispatchStageEntryAutomations } from "@/lib/automation-dispatch"
import { planAllows, type StageFeature } from "@/lib/plan"
import { entitlementsOf, minimumPlanName } from "@/lib/plan-service"
import type { ActionResult } from "@/actions/auth"
import { findBuiltInTemplate, templateStagesSchema, type TemplateStage } from "@/lib/pipeline-templates"

/**
 * "Configure" is its own permission axis from "Move" (PipelineStageRole)
 * and "Work"/"View" (existing lead-level checks) — deliberately org-level
 * and unrelated to any per-stage role, per the planning discussion.
 */
function requirePipelineManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") {
    throw new Error("Only workspace owners and admins can configure pipelines")
  }
}

const createPipelineSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
})

export type CreatePipelineResult = ActionResult<{ id: string }>

/** The stages for a new pipeline: a built-in template, one this workspace saved, or null for a blank start. */
async function resolveTemplateStages(organizationId: string, templateId: string): Promise<TemplateStage[] | null | "missing"> {
  if (!templateId || templateId === "blank") return null
  if (templateId.startsWith("builtin:")) return findBuiltInTemplate(templateId)?.stages ?? "missing"
  if (templateId.startsWith("custom:")) {
    const saved = await prisma.pipelineTemplate.findFirst({ where: { id: templateId.slice("custom:".length), organizationId }, select: { stages: true } })
    const parsed = saved ? templateStagesSchema.safeParse(saved.stages) : null
    return parsed?.success ? parsed.data : "missing"
  }
  return "missing"
}

export async function createPipeline(_prev: unknown, formData: FormData): Promise<CreatePipelineResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = createPipelineSchema.safeParse({ name: formData.get("name") })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  const templateId = typeof formData.get("templateId") === "string" ? String(formData.get("templateId")) : "blank"
  const templateStages = await resolveTemplateStages(organization.id, templateId)
  if (templateStages === "missing") return { ok: false, message: "That template is no longer available. Choose another" }

  const pipeline = await prisma.$transaction(async (tx) => {
    const pipeline = await tx.pipeline.create({
      data: { organizationId: organization.id, name: parsed.data.name },
    })
    if (templateStages) {
      // Open stages are worked by a telecaller; won and lost stages keep whoever had the lead.
      for (const [position, item] of templateStages.entries()) {
        await tx.pipelineStage.create({
          data: {
            pipelineId: pipeline.id, name: item.name, color: item.color, position,
            isEntryStage: position === 0, isWonStage: item.kind === "WON", isLostStage: item.kind === "LOST",
            handlerType: item.kind === "OPEN" ? "TELECALLER" : "KEEP_CURRENT",
          },
        })
      }
    } else {
      // Never a blank pipeline: seed one entry stage so a lead has somewhere to land.
      await tx.pipelineStage.create({
        data: { pipelineId: pipeline.id, name: "New", position: 0, isEntryStage: true, handlerType: "TELECALLER" },
      })
    }
    return pipeline
  })

  revalidatePath("/dashboard/pipelines")
  return { ok: true, data: { id: pipeline.id } }
}

const renamePipelineSchema = z.object({
  pipelineId: z.string().min(1),
  name: z.string().trim().min(1, "Name is required").max(80),
})

export async function renamePipeline(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = renamePipelineSchema.safeParse({
    pipelineId: formData.get("pipelineId"),
    name: formData.get("name"),
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  const pipeline = await prisma.pipeline.findFirst({
    where: { id: parsed.data.pipelineId, organizationId: organization.id },
  })
  if (!pipeline) return { ok: false, message: "Pipeline not found" }

  await prisma.pipeline.update({ where: { id: pipeline.id }, data: { name: parsed.data.name } })

  revalidatePath("/dashboard/pipelines")
  revalidatePath(`/dashboard/pipelines/${pipeline.id}`)
  return { ok: true }
}

/** Refuses to delete the default pipeline or one that still has leads on it — no cross-pipeline lead migration exists yet. */
export async function deletePipeline(pipelineId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const pipeline = await prisma.pipeline.findFirst({
    where: { id: pipelineId, organizationId: organization.id },
    include: { _count: { select: { leads: true } } },
  })
  if (!pipeline) return { ok: false, message: "Pipeline not found" }
  if (pipeline.isDefault) return { ok: false, message: "The default pipeline can't be deleted" }
  if (pipeline._count.leads > 0) {
    return { ok: false, message: `Move the ${pipeline._count.leads} lead(s) on this pipeline first` }
  }

  await prisma.pipeline.delete({ where: { id: pipeline.id } })

  revalidatePath("/dashboard/pipelines")
  return { ok: true }
}

const createStageSchema = z.object({
  pipelineId: z.string().min(1),
  name: z.string().trim().min(1, "Name is required").max(60),
})

export async function createStage(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = createStageSchema.safeParse({
    pipelineId: formData.get("pipelineId"),
    name: formData.get("name"),
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  const pipeline = await prisma.pipeline.findFirst({
    where: { id: parsed.data.pipelineId, organizationId: organization.id },
    include: { _count: { select: { stages: true } } },
  })
  if (!pipeline) return { ok: false, message: "Pipeline not found" }

  await prisma.pipelineStage.create({
    data: { pipelineId: pipeline.id, name: parsed.data.name, position: pipeline._count.stages },
  })

  revalidatePath(`/dashboard/pipelines/${pipeline.id}`)
  return { ok: true }
}

const renameStageSchema = z.object({
  stageId: z.string().min(1),
  name: z.string().trim().min(1, "Name is required").max(60),
})

export async function renameStage(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = renameStageSchema.safeParse({
    stageId: formData.get("stageId"),
    name: formData.get("name"),
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  const stage = await prisma.pipelineStage.findFirst({
    where: { id: parsed.data.stageId, pipeline: { organizationId: organization.id } },
  })
  if (!stage) return { ok: false, message: "Stage not found" }

  await prisma.pipelineStage.update({ where: { id: stage.id }, data: { name: parsed.data.name } })

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  return { ok: true }
}

/**
 * Sets a stage's isEntryStage/isWonStage/isLostStage flags. Setting
 * isEntryStage true on one stage always clears it on every other stage in
 * the same pipeline — exactly one entry stage per pipeline, enforced here
 * rather than left to the UI.
 */
export async function setStageFlags(
  stageId: string,
  flags: { isEntryStage?: boolean; isWonStage?: boolean; isLostStage?: boolean; requiresQualification?: boolean }
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const stage = await prisma.pipelineStage.findFirst({
    where: { id: stageId, pipeline: { organizationId: organization.id } },
  })
  if (!stage) return { ok: false, message: "Stage not found" }

  if (flags.isEntryStage === false && stage.isEntryStage) {
    return { ok: false, message: "A pipeline always needs exactly one entry stage — mark another stage as entry instead" }
  }

  await prisma.$transaction(async (tx) => {
    if (flags.isEntryStage) {
      await tx.pipelineStage.updateMany({
        where: { pipelineId: stage.pipelineId, id: { not: stage.id } },
        data: { isEntryStage: false },
      })
    }
    await tx.pipelineStage.update({
      where: { id: stage.id },
      data: {
        ...(flags.isEntryStage !== undefined ? { isEntryStage: flags.isEntryStage } : {}),
        ...(flags.isWonStage !== undefined ? { isWonStage: flags.isWonStage } : {}),
        ...(flags.isLostStage !== undefined ? { isLostStage: flags.isLostStage } : {}),
        ...(flags.requiresQualification !== undefined ? { requiresQualification: flags.requiresQualification } : {}),
      },
    })
  })

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  return { ok: true }
}

/** Null clears the SLA (no escalation for this stage). */
export async function setStageSla(stageId: string, hours: number | null): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  if (hours !== null && (!Number.isInteger(hours) || hours < 1 || hours > 8760)) {
    return { ok: false, message: "SLA must be a whole number of hours between 1 and 8760" }
  }

  const stage = await prisma.pipelineStage.findFirst({
    where: { id: stageId, pipeline: { organizationId: organization.id } },
    select: { id: true, pipelineId: true },
  })
  if (!stage) return { ok: false, message: "Stage not found" }

  await prisma.pipelineStage.update({ where: { id: stage.id }, data: { slaHours: hours } })

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  return { ok: true }
}

type StageFeatureFlags = {
  allowWhatsApp?: boolean
  allowEmail?: boolean
  allowMeeting?: boolean
  allowQuotation?: boolean
  allowPayment?: boolean
  allowWebhook?: boolean
}

/** Maps a StageFeatureFlags key to the StageFeature enum planAllows()/stageAllows() key off of. */
const FLAG_FEATURE: Record<keyof StageFeatureFlags, StageFeature> = {
  allowWhatsApp: "WHATSAPP",
  allowEmail: "EMAIL",
  allowMeeting: "MEETING",
  allowQuotation: "QUOTATION",
  allowPayment: "PAYMENT",
  allowWebhook: "WEBHOOK",
}

/**
 * Toggles which lead-detail actions this stage exposes. Read through
 * stageAllows() (src/lib/stage.ts), never a raw boolean, so adding a
 * seventh feature later is a change to that one function, not every screen
 * that checks a flag.
 *
 * Turning a flag ON is refused when the org's plan doesn't include that
 * feature — the button-level guard in the UI mirrors this, but the server
 * check is what actually matters. Turning a flag OFF is always allowed,
 * even below the org's plan, since that's never a plan violation.
 */
export async function setStageFeatureFlags(stageId: string, flags: StageFeatureFlags): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  for (const [key, value] of Object.entries(flags) as [keyof StageFeatureFlags, boolean | undefined][]) {
    if (value !== true) continue
    const feature = FLAG_FEATURE[key]
    const entitlements = entitlementsOf(organization)
    if (!planAllows(entitlements, feature)) {
      const needed = await minimumPlanName(feature)
      return {
        ok: false,
        message: `${feature.charAt(0)}${feature.slice(1).toLowerCase()} needs ${needed ? `the ${needed} plan or above` : "a higher plan"} — this company is on ${entitlements.planName}.`,
      }
    }
  }

  const stage = await prisma.pipelineStage.findFirst({
    where: { id: stageId, pipeline: { organizationId: organization.id } },
  })
  if (!stage) return { ok: false, message: "Stage not found" }

  await prisma.pipelineStage.update({ where: { id: stage.id }, data: flags })

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  return { ok: true }
}

const reorderSchema = z.object({
  pipelineId: z.string().min(1),
  stageIds: z.array(z.string().min(1)).min(1),
})

export async function reorderStages(input: { pipelineId: string; stageIds: string[] }): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = reorderSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Invalid request" }

  const stages = await prisma.pipelineStage.findMany({
    where: { pipelineId: parsed.data.pipelineId, pipeline: { organizationId: organization.id } },
    select: { id: true },
  })
  const knownIds = new Set(stages.map((s) => s.id))
  if (parsed.data.stageIds.length !== stages.length || !parsed.data.stageIds.every((id) => knownIds.has(id))) {
    return { ok: false, message: "Stage list doesn't match this pipeline" }
  }

  await prisma.$transaction(
    parsed.data.stageIds.map((id, index) =>
      prisma.pipelineStage.update({ where: { id }, data: { position: index } })
    )
  )

  revalidatePath(`/dashboard/pipelines/${parsed.data.pipelineId}`)
  return { ok: true }
}

export async function setStageHandler(
  stageId: string,
  handler: { type: "KEEP_CURRENT" | "TELECALLER" } | { type: "TEAM"; teamId: string },
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const stage = await prisma.pipelineStage.findFirst({
    where: { id: stageId, pipeline: { organizationId: organization.id } },
  })
  if (!stage) return { ok: false, message: "Stage not found" }

  if (handler.type === "TEAM") {
    const team = await prisma.team.findFirst({ where: { id: handler.teamId, organizationId: organization.id, active: true } })
    if (!team) return { ok: false, message: "Team not found" }
  }

  await prisma.pipelineStage.update({
    where: { id: stage.id },
    data: {
      handlerType: handler.type,
      handlerTeamId: handler.type === "TEAM" ? handler.teamId : null,
    },
  })

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  return { ok: true }
}

const deleteStageSchema = z.object({
  stageId: z.string().min(1),
  reassignToStageId: z.string().optional(),
})

/**
 * Deletes a stage. A stage with leads on it requires reassignToStageId —
 * every lead is moved there first, in the same transaction as the delete.
 * Deleting the pipeline's entry stage auto-promotes the next stage by
 * position to entry, so a pipeline is never left without one.
 */
export async function deleteStage(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, membership, user } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = deleteStageSchema.safeParse({
    stageId: formData.get("stageId"),
    reassignToStageId: formData.get("reassignToStageId") || undefined,
  })
  if (!parsed.success) return { ok: false, message: "Invalid request" }

  const stage = await prisma.pipelineStage.findFirst({
    where: { id: parsed.data.stageId, pipeline: { organizationId: organization.id } },
    include: {
      _count: { select: { leads: true } },
      pipeline: { include: { stages: { orderBy: { position: "asc" } } } },
    },
  })
  if (!stage) return { ok: false, message: "Stage not found" }

  const remainingStages = stage.pipeline.stages.filter((s) => s.id !== stage.id)
  if (remainingStages.length === 0) {
    return { ok: false, message: "A pipeline needs at least one stage" }
  }

  let reassignTo: string | null = null
  if (stage._count.leads > 0) {
    if (!parsed.data.reassignToStageId) {
      return { ok: false, message: `Move the ${stage._count.leads} lead(s) in this stage somewhere else first` }
    }
    const target = remainingStages.find((s) => s.id === parsed.data.reassignToStageId)
    if (!target) return { ok: false, message: "Destination stage not found in this pipeline" }
    reassignTo = target.id
  }

  const needsNewEntry = stage.isEntryStage
  const nextEntryStageId = needsNewEntry ? remainingStages[0].id : null

  try {
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${organization.id} FOR UPDATE`
      const leads = await tx.lead.findMany({ where: { stageId: stage.id, organizationId: organization.id }, select: { id: true } })
      if (leads.length && !reassignTo) throw new StageMoveError("Leads entered this stage. Choose a destination and try again.")
      for (const lead of leads) await moveLeadStage(tx, {
        organizationId: organization.id, actorId: user.id, actorRole: membership.role,
        leadId: lead.id, toStageId: reassignTo!,
        // Bulk admin reassignment when a stage is deleted, not a telecaller
        // losing a lead on a call — there's no per-lead reason UI here, so
        // if the destination happens to be a lost stage, record why plainly
        // rather than blocking pipeline reconfiguration.
        lostReason: "OTHER", lostReasonNote: "Bulk reassigned when its previous stage was deleted",
      })
      if (nextEntryStageId) await tx.pipelineStage.update({ where: { id: nextEntryStageId }, data: { isEntryStage: true } })
      await tx.pipelineStage.delete({ where: { id: stage.id } })
    }, { timeout: 30000 })
  } catch (error) {
    if (error instanceof StageMoveError) return { ok: false, message: error.message }
    throw error
  }

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  revalidatePath("/dashboard/leads")
  return { ok: true }
}

/**
 * The kanban board's drag-and-drop move — the single mutation path a card
 * drop goes through, same as logCall. moveLeadStage (src/lib/move-lead-stage.ts)
 * enforces org scoping and transfers ownership for the destination stage
 * inside one transaction.
 */
export async function moveLeadCard(
  leadId: string,
  toStageId: string,
  lostReason?: "BUDGET" | "TIMING" | "COMPETITOR" | "UNRESPONSIVE" | "NOT_QUALIFIED" | "OTHER",
  lostReasonNote?: string
): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()

  try {
    const { lead, stageChangeId } = await prisma.$transaction(tx => moveLeadStage(tx, {
      organizationId: organization.id, actorId: user.id, actorRole: membership.role,
      leadId, toStageId, lostReason, lostReasonNote,
    }), { timeout: 30000 })
    revalidatePath(`/dashboard/pipelines/${lead.pipelineId}/board`)
    revalidatePath(`/dashboard/calls/${lead.id}`)
    revalidatePath("/dashboard/calls")
    revalidatePath("/dashboard/leads")
    // Fires after the transaction commits, outside it — an external call
    // has no business holding the org row lock open, and its failure must
    // never undo or block the move that already succeeded.
    if (stageChangeId && lead.stageId) {
      await dispatchStageEntryAutomations({
        organizationId: organization.id, leadId: lead.id, stageId: lead.stageId,
        leadStageChangeId: stageChangeId, actorId: user.id,
      })
    }
    return { ok: true }
  } catch (error) {
    if (error instanceof StageMoveError) return { ok: false, message: error.message }
    throw error
  }
}

const setLeadValueSchema = z.object({
  leadId: z.string().min(1),
  value: z.coerce.number().min(0).max(999_999_999).nullable(),
})

export async function setLeadValue(leadId: string, value: number | null): Promise<ActionResult> {
  const { organization } = await requireOrg()

  const parsed = setLeadValueSchema.safeParse({ leadId, value })
  if (!parsed.success) return { ok: false, message: "Invalid value" }

  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId: organization.id } })
  if (!lead) return { ok: false, message: "Lead not found" }

  await prisma.lead.update({ where: { id: leadId }, data: { value: parsed.data.value } })

  if (lead.pipelineId) revalidatePath(`/dashboard/pipelines/${lead.pipelineId}/board`)
  return { ok: true }
}
