"use server"

import { revalidatePath } from "next/cache"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireSuperAdmin } from "@/lib/admin-auth"
import { customPlanKey, describeChange, entitlementsFromVersion, planEditSchema } from "@/lib/entitlements"
import type { ActionResult } from "@/actions/auth"

function refresh(planId?: string) {
  revalidatePath("/admin/plans")
  if (planId) revalidatePath(`/admin/plans/${planId}`)
  revalidatePath("/admin/clients")
  revalidatePath("/dashboard", "layout")
}

/**
 * Saves an edit as a new version of the plan. Existing clients either move to it right away or stay on the version they
 * are on, as the super admin chooses. Nothing is ever edited in place, so the old version stays exactly as it was.
 */
export async function savePlan(planId: string, input: unknown, applyToExisting: boolean): Promise<ActionResult<{ version: number; moved: number }>> {
  const admin = await requireSuperAdmin()
  const parsed = planEditSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the plan details" }
  const edit = parsed.data

  const plan = await prisma.planDefinition.findUnique({ where: { id: planId }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } })
  const latest = plan?.versions[0]
  if (!plan || !latest) return { ok: false, message: "Plan not found" }
  if (plan.archivedAt) return { ok: false, message: "This plan is archived. Restore it before editing" }

  const before = entitlementsFromVersion(plan, latest)
  const change = describeChange(before, { features: edit.features, limits: edit.limits, priceMonthly: edit.priceMonthly })
  const renamed = edit.name !== plan.name || edit.description !== plan.description
  if (change.nothing && !renamed) return { ok: false, message: "Nothing has changed" }

  try {
    const result = await prisma.$transaction(async (tx) => {
      let version = latest.version
      let moved = 0
      if (!change.nothing) {
        const created = await tx.planVersion.create({
          data: { planId, version: latest.version + 1, priceMonthly: edit.priceMonthly, features: edit.features, limits: edit.limits, note: edit.note || null, createdById: admin.id },
        })
        version = created.version
        if (applyToExisting) moved = (await tx.organization.updateMany({ where: { planDefinitionId: planId }, data: { planVersionId: created.id } })).count
      }
      if (renamed) await tx.planDefinition.update({ where: { id: planId }, data: { name: edit.name, description: edit.description } })
      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.id,
          action: "PLAN_EDITED",
          targetOrgName: `Plan: ${edit.name}`,
          metadata: { planId, fromVersion: latest.version, toVersion: version, applyToExisting, clientsMoved: moved, change: JSON.parse(JSON.stringify(change)) },
        },
      })
      return { version, moved }
    })
    refresh(planId)
    return { ok: true, data: result }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, message: "Someone else just edited this plan. Reload and try again" }
    throw error
  }
}

/** Starts a custom plan, usually for one client, from an existing plan's features and limits. */
export async function createCustomPlan(fromPlanId: string, name: string): Promise<ActionResult<{ planId: string }>> {
  const admin = await requireSuperAdmin()
  const trimmed = name.trim()
  if (trimmed.length < 2 || trimmed.length > 60) return { ok: false, message: "Give the plan a name of 2 to 60 characters" }
  const source = await prisma.planDefinition.findUnique({ where: { id: fromPlanId }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } })
  const latest = source?.versions[0]
  if (!source || !latest) return { ok: false, message: "Plan not found" }
  const keys = (await prisma.planDefinition.findMany({ select: { key: true } })).map((row) => row.key)
  const key = customPlanKey(trimmed, keys)
  const created = await prisma.$transaction(async (tx) => {
    const plan = await tx.planDefinition.create({ data: { key, name: trimmed, description: "", baseTier: source.baseTier, isCustom: true, sortOrder: 100 } })
    await tx.planVersion.create({ data: { planId: plan.id, version: 1, priceMonthly: latest.priceMonthly, features: latest.features, limits: latest.limits ?? {}, note: `Copied from ${source.name}`, createdById: admin.id } })
    await tx.adminAuditLog.create({ data: { adminUserId: admin.id, action: "PLAN_CREATED", targetOrgName: `Plan: ${trimmed}`, metadata: { planId: plan.id, copiedFrom: source.id } } })
    return plan
  })
  refresh()
  return { ok: true, data: { planId: created.id } }
}

/** Moves every client on this plan to its newest version, for a plan that was edited with "only new clients" earlier. */
export async function moveClientsToLatest(planId: string): Promise<ActionResult<{ moved: number }>> {
  const admin = await requireSuperAdmin()
  const plan = await prisma.planDefinition.findUnique({ where: { id: planId }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } })
  const latest = plan?.versions[0]
  if (!plan || !latest) return { ok: false, message: "Plan not found" }
  const moved = await prisma.$transaction(async (tx) => {
    const result = await tx.organization.updateMany({ where: { planDefinitionId: planId, NOT: { planVersionId: latest.id } }, data: { planVersionId: latest.id } })
    await tx.adminAuditLog.create({ data: { adminUserId: admin.id, action: "PLAN_EDITED", targetOrgName: `Plan: ${plan.name}`, metadata: { planId, moveToVersion: latest.version, clientsMoved: result.count } } })
    return result.count
  })
  refresh(planId)
  return { ok: true, data: { moved } }
}

/** Takes a plan off the list for new clients. Refused while any client is still on it. */
export async function archivePlan(planId: string): Promise<ActionResult> {
  const admin = await requireSuperAdmin()
  const plan = await prisma.planDefinition.findUnique({ where: { id: planId } })
  if (!plan) return { ok: false, message: "Plan not found" }
  if (!plan.isCustom) return { ok: false, message: "The built-in plans can be edited but not archived" }
  const clients = await prisma.organization.count({ where: { planDefinitionId: planId } })
  if (clients > 0) return { ok: false, message: `${clients} client${clients === 1 ? " is" : "s are"} still on this plan. Move them first` }
  await prisma.$transaction([
    prisma.planDefinition.update({ where: { id: planId }, data: { archivedAt: new Date() } }),
    prisma.adminAuditLog.create({ data: { adminUserId: admin.id, action: "PLAN_ARCHIVED", targetOrgName: `Plan: ${plan.name}`, metadata: { planId } } }),
  ])
  refresh(planId)
  return { ok: true }
}
