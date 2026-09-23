"use server"
import { z } from "zod"
import { revalidatePath } from "next/cache"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import type { ActionResult } from "@/actions/auth"

const schema = z.object({
  stageId: z.string().min(1),
  type: z.enum(["NONE", "SPECIFIC_USER", "ROLE_ROUND_ROBIN", "LEAST_LOADED"]),
  targetUserId: z.string().optional(),
  targetRole: z.enum(["OWNER", "ADMIN", "MEMBER", "TELECALLER"]).optional(),
})

export async function saveAssignmentRule(input: z.input<typeof schema>): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (!["OWNER", "ADMIN"].includes(membership.role)) return { ok: false, message: "Only owners and admins can configure assignment rules" }
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Invalid assignment rule" }
  const { stageId, type, targetUserId, targetRole } = parsed.data
  const result = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${organization.id} FOR UPDATE`
    const stage = await tx.pipelineStage.findFirst({ where: { id: stageId, pipeline: { organizationId: organization.id } } })
    if (!stage) return { ok: false as const, message: "Stage not found" }
    if (type === "NONE") {
      await tx.assignmentRule.deleteMany({ where: { pipelineStageId: stage.id } })
    } else {
      if (type === "SPECIFIC_USER") {
        if (!targetUserId || !await tx.membership.findFirst({ where: { organizationId: organization.id, userId: targetUserId, user: { active: true } } })) {
          return { ok: false as const, message: "Choose an active user from this workspace" }
        }
      } else if (!targetRole) return { ok: false as const, message: "Choose a target role" }
      const data = { type, targetUserId: type === "SPECIFIC_USER" ? targetUserId! : null, targetRole: type === "SPECIFIC_USER" ? null : targetRole!, lastAssignedUserId: null }
      await tx.assignmentRule.upsert({ where: { pipelineStageId: stage.id }, create: { pipelineStageId: stage.id, ...data }, update: data })
    }
    return { ok: true as const, pipelineId: stage.pipelineId }
  }, { timeout: 30000 })
  if (!result.ok) return result
  revalidatePath(`/dashboard/pipelines/${result.pipelineId}`)
  return { ok: true }
}
