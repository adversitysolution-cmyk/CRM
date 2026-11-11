"use server"

import { revalidatePath } from "next/cache"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { DAY_KEYS, hasOpenDay, parseBusinessHours } from "@/lib/business-hours"
import type { ActionResult } from "@/actions/auth"

const dayShape = z.object({ open: z.string(), close: z.string() }).nullable()

const workingSchema = z.object({
  alwaysOpen: z.boolean(),
  hours: z.object(Object.fromEntries(DAY_KEYS.map((key) => [key, dayShape])) as Record<(typeof DAY_KEYS)[number], typeof dayShape>),
  afterHoursReplyEnabled: z.boolean(),
  afterHoursReplyText: z.string().trim().max(600, "Keep the closed-hours message under 600 characters"),
  autoAssignLeads: z.boolean(),
  firstResponseMinutes: z.coerce.number().int().min(1, "Choose at least 1 minute").max(1440, "Choose 24 hours or less"),
  reassignOnMiss: z.boolean(),
})
export type WorkingSettingsInput = z.input<typeof workingSchema>

/** Working hours, the closed-hours reply, and how new leads and late replies are handled. Owners and admins only. */
export async function saveWorkingSettings(input: WorkingSettingsInput): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can change working hours" }
  const parsed = workingSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the settings and try again" }
  const { data } = parsed
  let businessHours: ReturnType<typeof parseBusinessHours> = null
  if (!data.alwaysOpen) {
    businessHours = parseBusinessHours(data.hours)
    if (!businessHours) return { ok: false, message: "Each open day needs an opening time that is earlier than its closing time" }
    if (!hasOpenDay(businessHours)) return { ok: false, message: "Leave at least one day open, or choose “Always open”" }
  }
  await prisma.organization.update({
    where: { id: organization.id },
    data: {
      businessHours: businessHours ?? Prisma.DbNull,
      afterHoursReplyEnabled: data.afterHoursReplyEnabled,
      afterHoursReplyText: data.afterHoursReplyText || null,
      autoAssignLeads: data.autoAssignLeads,
      firstResponseMinutes: data.firstResponseMinutes,
      reassignOnMiss: data.reassignOnMiss,
    },
  })
  revalidatePath("/dashboard/settings")
  revalidatePath("/dashboard/today")
  return { ok: true }
}

/** Away from work: new leads and late replies skip this person. A person can switch themselves; owners and admins can switch anyone. */
export async function setAvailability(userId: string, available: boolean): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()
  const manager = membership.role === "OWNER" || membership.role === "ADMIN"
  if (!manager && userId !== user.id) return { ok: false, message: "You can only change your own availability" }
  const target = await prisma.membership.findFirst({ where: { userId, organizationId: organization.id, role: { in: ["TELECALLER", "MEMBER"] } }, select: { id: true } })
  if (!target) return { ok: false, message: "Team member not found" }
  await prisma.membership.update({ where: { id: target.id }, data: { availableForLeads: available } })
  revalidatePath("/dashboard/settings/telecallers")
  revalidatePath("/dashboard/today")
  return { ok: true }
}

/** Picks who receives a pipeline's new leads. An empty list means every available telecaller. */
export async function savePipelineAssignees(pipelineId: string, userIds: string[]): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can choose who receives leads" }
  const pipeline = await prisma.pipeline.findFirst({ where: { id: pipelineId, organizationId: organization.id }, select: { id: true } })
  if (!pipeline) return { ok: false, message: "Pipeline not found" }
  const valid = await prisma.membership.findMany({ where: { organizationId: organization.id, userId: { in: userIds }, role: { in: ["TELECALLER", "MEMBER"] } }, select: { userId: true } })
  await prisma.$transaction([
    prisma.pipelineAssignee.deleteMany({ where: { pipelineId } }),
    prisma.pipelineAssignee.createMany({ data: valid.map((row) => ({ pipelineId, userId: row.userId })) }),
  ])
  revalidatePath(`/dashboard/pipelines/${pipelineId}`)
  return { ok: true }
}
