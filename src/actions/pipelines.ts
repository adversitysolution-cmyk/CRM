"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { resolveStageTransition } from "@/lib/stage"
import type { ActionResult } from "@/actions/auth"
import type { MemberRole } from "@prisma/client"

const MEMBER_ROLES = ["OWNER", "ADMIN", "MEMBER", "TELECALLER"] as const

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

export async function createPipeline(_prev: unknown, formData: FormData): Promise<CreatePipelineResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = createPipelineSchema.safeParse({ name: formData.get("name") })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  const pipeline = await prisma.$transaction(async (tx) => {
    const pipeline = await tx.pipeline.create({
      data: { organizationId: organization.id, name: parsed.data.name },
    })
    // Never a blank pipeline: seed one entry stage so a lead has somewhere to land.
    await tx.pipelineStage.create({
      data: { pipelineId: pipeline.id, name: "New", position: 0, isEntryStage: true },
    })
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
  flags: { isEntryStage?: boolean; isWonStage?: boolean; isLostStage?: boolean }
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
      },
    })
  })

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

/**
 * Toggles which lead-detail actions this stage exposes. Read through
 * stageAllows() (src/lib/stage.ts), never a raw boolean, so adding a
 * seventh feature later is a change to that one function, not every screen
 * that checks a flag.
 */
export async function setStageFeatureFlags(stageId: string, flags: StageFeatureFlags): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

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

/** Replaces a stage's allowed-mover roles wholesale. An empty list means unrestricted (any role may move a lead here). */
export async function setStageRoles(stageId: string, roles: MemberRole[]): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const validRoles = roles.filter((r): r is MemberRole => (MEMBER_ROLES as readonly string[]).includes(r))

  const stage = await prisma.pipelineStage.findFirst({
    where: { id: stageId, pipeline: { organizationId: organization.id } },
  })
  if (!stage) return { ok: false, message: "Stage not found" }

  await prisma.$transaction([
    prisma.pipelineStageRole.deleteMany({ where: { pipelineStageId: stage.id } }),
    ...(validRoles.length > 0
      ? [
          prisma.pipelineStageRole.createMany({
            data: validRoles.map((role) => ({ pipelineStageId: stage.id, role })),
          }),
        ]
      : []),
  ])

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
  const { organization, membership } = await requireOrg()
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

  await prisma.$transaction([
    ...(reassignTo
      ? [prisma.lead.updateMany({ where: { stageId: stage.id }, data: { stageId: reassignTo } })]
      : []),
    ...(nextEntryStageId
      ? [prisma.pipelineStage.update({ where: { id: nextEntryStageId }, data: { isEntryStage: true } })]
      : []),
    prisma.pipelineStage.delete({ where: { id: stage.id } }),
  ])

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  revalidatePath("/dashboard/leads")
  return { ok: true }
}

/**
 * The kanban board's drag-and-drop move — the single mutation path a card
 * drop goes through. Everything resolveStageTransition enforces (org
 * scoping, PipelineStageRole) applies here; the transaction that follows is
 * what actually makes it atomic: the lead's stage and the timeline entry
 * either both land or neither does.
 */
export async function moveLeadCard(leadId: string, toStageId: string): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()

  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId: organization.id },
    include: { pipelineStage: { select: { name: true } } },
  })
  if (!lead) return { ok: false, message: "Lead not found" }

  const result = await resolveStageTransition(organization.id, toStageId, membership.role as MemberRole)
  if (!result.ok) return { ok: false, message: result.message }
  const { transition } = result

  if (transition.stageId === lead.stageId) return { ok: true }

  await prisma.$transaction([
    prisma.lead.update({
      where: { id: lead.id },
      data: {
        stageId: transition.stageId,
        pipelineId: transition.pipelineId,
        stage: transition.stage,
        convertedAt: transition.isWonStage ? new Date() : lead.convertedAt,
      },
    }),
    prisma.leadStageChange.create({
      data: {
        leadId: lead.id,
        organizationId: organization.id,
        fromStageName: lead.pipelineStage?.name ?? null,
        toStageName: transition.stageName,
        changedById: user.id,
      },
    }),
  ])

  revalidatePath(`/dashboard/pipelines/${transition.pipelineId}/board`)
  revalidatePath(`/dashboard/calls/${lead.id}`)
  revalidatePath("/dashboard/leads")
  return { ok: true }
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
