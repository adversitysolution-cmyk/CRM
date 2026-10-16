"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { TEMPLATE_LIMITS, templateDetailsSchema, templateStagesSchema, type TemplateStage } from "@/lib/pipeline-templates"
import type { ActionResult } from "@/actions/auth"

/** Templates are shared by the whole workspace, so only owners and admins create, change or delete them. */
async function requireTemplateManager() {
  const context = await requireOrg()
  if (context.membership.role !== "OWNER" && context.membership.role !== "ADMIN") return null
  return context
}
const DENIED = { ok: false, message: "Only owners and admins can manage pipeline templates" } as const

function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Check the template and try again"
}

/** Creates a template, or updates one when `id` is given. */
export async function saveTemplate(input: { id?: string; name: string; description?: string; stages: unknown }): Promise<ActionResult<{ id: string }>> {
  const context = await requireTemplateManager()
  if (!context) return DENIED
  const details = templateDetailsSchema.safeParse({ name: input.name, description: input.description ?? "" })
  if (!details.success) return { ok: false, message: firstIssue(details.error) }
  const stages = templateStagesSchema.safeParse(input.stages)
  if (!stages.success) return { ok: false, message: firstIssue(stages.error) }
  const { organization, user } = context

  try {
    if (input.id) {
      const updated = await prisma.pipelineTemplate.updateMany({
        where: { id: input.id, organizationId: organization.id },
        data: { name: details.data.name, description: details.data.description, stages: stages.data as Prisma.InputJsonValue },
      })
      if (!updated.count) return { ok: false, message: "Template not found" }
      revalidatePath("/dashboard/pipelines/templates")
      return { ok: true, data: { id: input.id } }
    }
    const count = await prisma.pipelineTemplate.count({ where: { organizationId: organization.id } })
    if (count >= TEMPLATE_LIMITS.maxCustomTemplates) return { ok: false, message: `You can keep up to ${TEMPLATE_LIMITS.maxCustomTemplates} templates. Delete one you no longer use first` }
    const created = await prisma.pipelineTemplate.create({
      data: { organizationId: organization.id, createdById: user.id, name: details.data.name, description: details.data.description, stages: stages.data as Prisma.InputJsonValue },
      select: { id: true },
    })
    revalidatePath("/dashboard/pipelines/templates")
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, message: "You already have a template with that name" }
    throw error
  }
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  const context = await requireTemplateManager()
  if (!context) return DENIED
  const deleted = await prisma.pipelineTemplate.deleteMany({ where: { id, organizationId: context.organization.id } })
  if (!deleted.count) return { ok: false, message: "Template not found" }
  revalidatePath("/dashboard/pipelines/templates")
  return { ok: true }
}

/** Saves the stages of an existing pipeline as a template, so the same layout can be reused later. */
export async function savePipelineAsTemplate(pipelineId: string, name: string, description?: string): Promise<ActionResult<{ id: string }>> {
  const context = await requireTemplateManager()
  if (!context) return DENIED
  const pipeline = await prisma.pipeline.findFirst({
    where: { id: pipelineId, organizationId: context.organization.id },
    select: { stages: { orderBy: { position: "asc" }, select: { name: true, color: true, isWonStage: true, isLostStage: true, isEntryStage: true } } },
  })
  if (!pipeline) return { ok: false, message: "Pipeline not found" }
  // The entry stage always comes first in a template, whatever its position is in the pipeline.
  const ordered = [...pipeline.stages.filter((stage) => stage.isEntryStage), ...pipeline.stages.filter((stage) => !stage.isEntryStage)]
  const stages: TemplateStage[] = ordered.map((stage) => ({ name: stage.name, color: /^#[0-9a-fA-F]{6}$/.test(stage.color) ? stage.color : "#6B7280", kind: stage.isWonStage ? "WON" : stage.isLostStage ? "LOST" : "OPEN" }))
  return saveTemplate({ name, description, stages })
}
