"use server"

import { gate } from "@/lib/setup-gate"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { conditionConfigSchema, ruleProblem } from "@/lib/journeys/conditions"
import { emptyGraph } from "@/lib/journeys/graph"
import { buildPlanGraph, planTemplate } from "@/lib/journeys/plan-templates"
import type { ActionResult } from "@/actions/auth"

const MAX_JOURNEYS = 200

async function manager() {
  const ctx = await requireOrg()
  if (ctx.membership.role !== "OWNER" && ctx.membership.role !== "ADMIN") return null
  return ctx
}
const DENIED = { ok: false as const, message: "Only owners and admins can change follow-up plans" }

const createSchema = z.object({ templateKey: z.string().max(40), name: z.string().trim().min(1, "Give the plan a name").max(120), purpose: z.enum(["FOLLOW_UP", "NURTURE", "AFTER_SALES"]).default("FOLLOW_UP") })

/** Starts a plan from one of the ready-made ones (or blank). It is a draft: the owner picks the WhatsApp templates and launches it from the builder. */
export async function createPlan(input: { templateKey: string; name: string; purpose?: "FOLLOW_UP" | "NURTURE" | "AFTER_SALES" }): Promise<ActionResult<{ id: string }>> {
  const ctx = await manager()
  if (!ctx) return DENIED
  const parsed = createSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the details" }
  const blocked = await gate(ctx.organization, ["pipeline"])
  if (blocked) return blocked
  const template = planTemplate(parsed.data.templateKey)
  if (template && template.purpose !== parsed.data.purpose) return { ok: false, message: "That ready-made plan is for the other kind of plan" }
  if (parsed.data.templateKey !== "blank" && !template) return { ok: false, message: "Choose one of the plans, or start blank" }
  if ((await prisma.journey.count({ where: { organizationId: ctx.organization.id, status: { not: "ARCHIVED" } } })) >= MAX_JOURNEYS) return { ok: false, message: `You can have up to ${MAX_JOURNEYS} journeys and plans. Archive some first.` }
  const last = await prisma.journey.aggregate({ where: { organizationId: ctx.organization.id, isPlan: true, planPurpose: parsed.data.purpose, status: { not: "ARCHIVED" } }, _max: { planPriority: true } })
  const journey = await prisma.journey.create({
    data: {
      organizationId: ctx.organization.id,
      name: parsed.data.name,
      description: template?.blurb ?? null,
      isPlan: true,
      planKey: template?.key ?? null,
      // New plans go last, so they never take leads from the plans above them until the owner moves them up.
      planPriority: (last._max.planPriority ?? 0) + 10,
      planPurpose: parsed.data.purpose,
      draftGraph: (template ? buildPlanGraph(template) : { ...emptyGraph, nodes: [{ id: "t1", type: "trigger.new_lead", position: { x: 0, y: 0 }, config: { sourceIds: [] } }] }) as unknown as Prisma.InputJsonValue,
      createdById: ctx.user.id,
    },
    select: { id: true },
  })
  revalidatePath("/dashboard/plans")
  revalidatePath("/dashboard/journeys")
  return { ok: true, data: { id: journey.id } }
}

/** Moves a plan up or down the order. The first plan whose rules fit a lead is the one it gets. */
export async function movePlan(journeyId: string, direction: "up" | "down"): Promise<ActionResult> {
  const ctx = await manager()
  if (!ctx) return DENIED
  const moving = await prisma.journey.findFirst({ where: { id: journeyId, organizationId: ctx.organization.id, isPlan: true }, select: { planPurpose: true } })
  if (!moving) return { ok: false, message: "Plan not found" }
  // Plans are ordered within their own kind: follow-up plans among themselves, nurture plans among themselves.
  const plans = await prisma.journey.findMany({ where: { organizationId: ctx.organization.id, isPlan: true, planPurpose: moving.planPurpose, status: { not: "ARCHIVED" } }, orderBy: [{ planPriority: "asc" }, { createdAt: "asc" }], select: { id: true } })
  const index = plans.findIndex((plan) => plan.id === journeyId)
  const swap = direction === "up" ? index - 1 : index + 1
  if (index < 0 || swap < 0 || swap >= plans.length) return { ok: false, message: "It cannot move further" }
  const order = plans.map((plan) => plan.id)
  ;[order[index], order[swap]] = [order[swap], order[index]]
  // Renumber 10, 20, 30...: ties and gaps can never confuse the order.
  await prisma.$transaction(order.map((id, position) => prisma.journey.update({ where: { id }, data: { planPriority: (position + 1) * 10 } })))
  revalidatePath("/dashboard/plans")
  return { ok: true }
}

/** Who gets this plan. The rules are checked against this workspace, since the browser could send any id. */
export async function savePlanRules(journeyId: string, config: unknown): Promise<ActionResult> {
  const ctx = await manager()
  if (!ctx) return DENIED
  const parsed = conditionConfigSchema.safeParse(config)
  if (!parsed.success) return { ok: false, message: "Those rules are not valid" }
  for (const rule of parsed.data.rules) {
    const problem = ruleProblem(rule)
    if (problem) return { ok: false, message: problem }
  }
  const organizationId = ctx.organization.id
  const ids = (field: "stage" | "source" | "pipeline" | "interest") => parsed.data.rules.flatMap((rule) => (rule.field === field ? rule.values : []))
  const [stages, sources, pipelines, products] = await Promise.all([
    ids("stage").length ? prisma.pipelineStage.count({ where: { pipeline: { organizationId }, id: { in: ids("stage") } } }) : Promise.resolve(0),
    ids("source").length ? prisma.leadSource.count({ where: { organizationId, id: { in: ids("source") } } }) : Promise.resolve(0),
    ids("pipeline").length ? prisma.pipeline.count({ where: { organizationId, id: { in: ids("pipeline") } } }) : Promise.resolve(0),
    ids("interest").length ? prisma.product.count({ where: { organizationId, id: { in: ids("interest") } } }) : Promise.resolve(0),
  ])
  if (stages !== new Set(ids("stage")).size || sources !== new Set(ids("source")).size || pipelines !== new Set(ids("pipeline")).size || products !== new Set(ids("interest")).size) return { ok: false, message: "One of the things you chose no longer exists. Reload and try again" }
  const done = await prisma.journey.updateMany({ where: { id: journeyId, organizationId, isPlan: true, status: { not: "ARCHIVED" } }, data: { planMatch: parsed.data as unknown as Prisma.InputJsonValue } })
  if (!done.count) return { ok: false, message: "Plan not found" }
  revalidatePath("/dashboard/plans")
  return { ok: true }
}
