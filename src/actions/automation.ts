"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { retryAutomationDispatch } from "@/lib/automation-dispatch"
import { randomToken } from "@/lib/crypto"
import { validateWebhookUrl } from "@/lib/webhook-url"
import type { ActionResult } from "@/actions/auth"

function requirePipelineManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") {
    throw new Error("Only workspace owners and admins can configure automations")
  }
}

const saveAutomationRuleSchema = z.object({
  stageId: z.string().min(1),
  actionType: z.enum(["SEND_EMAIL", "SEND_WHATSAPP"]),
  subject: z.string().trim().max(200).optional(),
  body: z.string().trim().max(2000),
  active: z.boolean(),
})

/** Upserts the (at most one) rule for this stage + action type. */
export async function saveAutomationRule(input: z.input<typeof saveAutomationRuleSchema>): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = saveAutomationRuleSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Invalid automation rule" }
  const { stageId, actionType, subject, body, active } = parsed.data

  const stage = await prisma.pipelineStage.findFirst({ where: { id: stageId, pipeline: { organizationId: organization.id } } })
  if (!stage) return { ok: false, message: "Stage not found" }

  const config = actionType === "SEND_EMAIL" ? { subject: subject ?? "", body } : { body }

  await prisma.automationRule.upsert({
    where: { pipelineStageId_actionType: { pipelineStageId: stageId, actionType } },
    create: { pipelineStageId: stageId, actionType, config, active },
    update: { config, active },
  })

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  return { ok: true }
}

export async function deleteAutomationRule(ruleId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const rule = await prisma.automationRule.findFirst({
    where: { id: ruleId, pipelineStage: { pipeline: { organizationId: organization.id } } },
    include: { pipelineStage: true },
  })
  if (!rule) return { ok: false, message: "Automation rule not found" }

  await prisma.automationRule.delete({ where: { id: rule.id } })

  revalidatePath(`/dashboard/pipelines/${rule.pipelineStage.pipelineId}`)
  return { ok: true }
}

const createWebhookSchema = z.object({
  stageId: z.string().min(1),
  url: z.string().trim().url("Enter a valid URL"),
})

export type CreateWebhookResult = ActionResult<{ id: string; secret: string }>

/** Creates a webhook and returns its secret once — it's never readable again after this, same as an API key. */
export async function createWebhook(_prev: unknown, formData: FormData): Promise<CreateWebhookResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const parsed = createWebhookSchema.safeParse({
    stageId: formData.get("stageId"),
    url: formData.get("url"),
  })
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid webhook" }

  const checkedUrl = await validateWebhookUrl(parsed.data.url)
  if (!checkedUrl.ok) return { ok: false, message: checkedUrl.message }

  const stage = await prisma.pipelineStage.findFirst({ where: { id: parsed.data.stageId, pipeline: { organizationId: organization.id } } })
  if (!stage) return { ok: false, message: "Stage not found" }

  const secret = randomToken(24)
  const webhook = await prisma.webhook.create({
    data: { organizationId: organization.id, pipelineStageId: stage.id, url: checkedUrl.url, secret },
  })

  revalidatePath(`/dashboard/pipelines/${stage.pipelineId}`)
  return { ok: true, data: { id: webhook.id, secret } }
}

export async function setWebhookActive(webhookId: string, active: boolean): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const webhook = await prisma.webhook.findFirst({ where: { id: webhookId, organizationId: organization.id }, include: { pipelineStage: true } })
  if (!webhook) return { ok: false, message: "Webhook not found" }

  await prisma.webhook.update({ where: { id: webhook.id }, data: { active } })

  revalidatePath(`/dashboard/pipelines/${webhook.pipelineStage.pipelineId}`)
  return { ok: true }
}

export async function deleteWebhook(webhookId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const webhook = await prisma.webhook.findFirst({ where: { id: webhookId, organizationId: organization.id }, include: { pipelineStage: true } })
  if (!webhook) return { ok: false, message: "Webhook not found" }

  await prisma.webhook.delete({ where: { id: webhook.id } })

  revalidatePath(`/dashboard/pipelines/${webhook.pipelineStage.pipelineId}`)
  return { ok: true }
}

export async function retryDispatch(logId: string): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()
  requirePipelineManager(membership.role)

  const result = await retryAutomationDispatch(organization.id, logId, user.id)
  if (!result.ok) return { ok: false, message: result.error ?? "Retry failed" }
  return { ok: true }
}
