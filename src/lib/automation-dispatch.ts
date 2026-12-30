import { onPurchase } from "@/lib/after-sales"
import "server-only"
import { prisma } from "@/lib/db"
import { sendLeadEmail } from "@/lib/mailer"
import { sendWhatsAppMessage } from "@/lib/providers/whatsapp"
import { hmacSha256Hex } from "@/lib/crypto"
import { notifyOrganizationRoles } from "@/lib/notifications"
import { buildLeadOnboardingPayload } from "@/lib/lead-payload"
import { postToPinnedAddress, validateWebhookUrl } from "@/lib/webhook-url"
import { fireJourneyTriggers } from "@/lib/journeys/triggers"
import type { AutomationActionType } from "@prisma/client"

type EmailConfig = { subject?: string; body?: string }
type WhatsAppConfig = { body?: string }

type JobResult = { ok: boolean; error?: string }

type LeadForDispatch = { id: string; name: string | null; email: string | null; phone: string | null }

/**
 * Fires every active automation rule and webhook configured for a stage,
 * once a lead has actually entered it (never on a same-stage no-op — the
 * caller only calls this when moveLeadStage returned a real stageChangeId).
 * Called after moveLeadStage's transaction commits, never inside it: an
 * external call (email/WhatsApp/webhook) has no business holding a Postgres
 * row lock open, and its failure must never roll back or block the stage
 * move that already landed. Never throws — every failure is caught, written
 * to AutomationDispatchLog, and swallowed.
 */
export async function dispatchStageEntryAutomations(params: {
  organizationId: string
  leadId: string
  stageId: string
  leadStageChangeId: string
  actorId: string
}): Promise<void> {
  // A lead entering a stage can also start a journey that listens for it.
  await fireJourneyTriggers([{ type: "stage", organizationId: params.organizationId, leadId: params.leadId, stageId: params.stageId }])
  const stage = await prisma.pipelineStage.findUnique({
    where: { id: params.stageId },
    include: {
      automationRules: { where: { active: true } },
      webhooks: { where: { active: true } },
    },
  })
  if (!stage) return
  // Reaching a won stage is a purchase: sales messages stop and after-sales care begins.
  if (stage.isWonStage) await onPurchase({ organizationId: params.organizationId, leadId: params.leadId, actorId: params.actorId })

  const lead = await prisma.lead.findUnique({
    where: { id: params.leadId },
    select: { id: true, name: true, email: true, phone: true },
  })
  if (!lead) return

  type Job = {
    actionType: AutomationActionType
    automationRuleId: string | null
    webhookId: string | null
    run: () => Promise<JobResult>
  }
  const jobs: Job[] = []

  for (const rule of stage.automationRules) {
    if (rule.actionType === "SEND_EMAIL" && stage.allowEmail) {
      jobs.push({
        actionType: "SEND_EMAIL",
        automationRuleId: rule.id,
        webhookId: null,
        run: () => sendAutomatedEmail(params.organizationId, lead, rule.config as EmailConfig, params.actorId),
      })
    } else if (rule.actionType === "SEND_WHATSAPP" && stage.allowWhatsApp) {
      jobs.push({
        actionType: "SEND_WHATSAPP",
        automationRuleId: rule.id,
        webhookId: null,
        run: () => sendAutomatedWhatsApp(params.organizationId, lead, rule.config as WhatsAppConfig, params.actorId),
      })
    }
  }

  if (stage.allowWebhook) {
    for (const webhook of stage.webhooks) {
      jobs.push({
        actionType: "WEBHOOK",
        automationRuleId: null,
        webhookId: webhook.id,
        run: () => sendStageWebhook(webhook, stage, lead.id, params.organizationId),
      })
    }
  }

  for (const job of jobs) {
    await runAndLog({
      organizationId: params.organizationId,
      leadId: params.leadId,
      leadStageChangeId: params.leadStageChangeId,
      actionType: job.actionType,
      automationRuleId: job.automationRuleId,
      webhookId: job.webhookId,
      run: job.run,
    })
  }
}

async function runAndLog(input: {
  organizationId: string
  leadId: string
  leadStageChangeId: string
  actionType: AutomationActionType
  automationRuleId: string | null
  webhookId: string | null
  run: () => Promise<JobResult>
}) {
  const idempotencyKey = `${input.leadStageChangeId}:${input.automationRuleId ?? input.webhookId}`

  let log
  try {
    log = await prisma.automationDispatchLog.create({
      data: {
        organizationId: input.organizationId,
        leadId: input.leadId,
        leadStageChangeId: input.leadStageChangeId,
        automationRuleId: input.automationRuleId,
        webhookId: input.webhookId,
        actionType: input.actionType,
        status: "PENDING",
        idempotencyKey,
      },
    })
  } catch {
    // Unique constraint hit — this exact stage-entry event already dispatched this rule/webhook. Don't double-fire.
    return
  }

  try {
    const result = await input.run()
    await saveDispatchResult(log.id, input, result)
  } catch (err) {
    await saveDispatchResult(log.id, input, {
      ok: false,
      error: err instanceof Error ? err.message : "Unknown error",
    })
  }
}

async function saveDispatchResult(
  logId: string,
  input: {
    organizationId: string
    leadId: string
    actionType: AutomationActionType
  },
  result: JobResult
) {
  const error = result.error ?? "Unknown error"
  await prisma.$transaction(async (tx) => {
    await tx.automationDispatchLog.update({
      where: { id: logId },
      data: {
        status: result.ok ? "SUCCESS" : "FAILED",
        attempts: { increment: 1 },
        lastError: result.ok ? null : error,
      },
    })
    if (!result.ok)
      await notifyOrganizationRoles(tx, input.organizationId, ["OWNER", "ADMIN"], {
        type: "AUTOMATION_FAILED",
        priority: "IMPORTANT",
        title: "Automation needs attention",
        body: `${input.actionType.replaceAll("_", " ")} failed for a lead: ${error}`,
        href: "/dashboard/pipelines",
        dedupeKey: `automation-failed:${logId}`,
      })
  })
}

async function sendAutomatedEmail(
  organizationId: string,
  lead: LeadForDispatch,
  config: EmailConfig,
  actorId: string
): Promise<JobResult> {
  if (!lead.email) return { ok: false, error: "Lead has no email on file" }
  const subject = config.subject?.trim() || "Update on your inquiry"
  const body = config.body?.trim() || ""
  const result = await sendLeadEmail({ to: lead.email, subject, body })

  await prisma.leadMessage.create({
    data: {
      leadId: lead.id,
      organizationId,
      sentById: actorId,
      channel: "EMAIL",
      status: result.ok ? "SENT" : "QUEUED",
      subject,
      body,
      aiGenerated: false,
      providerError: result.ok ? null : result.message,
    },
  })

  return result.ok ? { ok: true } : { ok: false, error: result.message }
}

async function sendAutomatedWhatsApp(
  organizationId: string,
  lead: LeadForDispatch,
  config: WhatsAppConfig,
  actorId: string
): Promise<JobResult> {
  if (!lead.phone) return { ok: false, error: "Lead has no phone on file" }
  const body = config.body?.trim() || ""
  const result = await sendWhatsAppMessage({ toPhone: lead.phone, body, leadId: lead.id })

  await prisma.leadMessage.create({
    data: {
      leadId: lead.id,
      organizationId,
      sentById: actorId,
      channel: "WHATSAPP",
      status: result.ok ? "SENT" : "QUEUED",
      body,
      aiGenerated: false,
      providerError: result.ok ? null : result.message,
    },
  })

  return result.ok ? { ok: true } : { ok: false, error: result.message }
}

/**
 * Picks the event a stage's webhooks fire on entry: the rich lead.converted
 * payload for a won stage (the actual product — "here's a fully qualified
 * customer to onboard"), the generic stage_entered shape otherwise.
 */
async function sendStageWebhook(
  webhook: { url: string; secret: string },
  stage: { id: string; name: string; isWonStage: boolean },
  leadId: string,
  organizationId: string
): Promise<JobResult> {
  if (stage.isWonStage) {
    const data = await buildLeadOnboardingPayload(leadId, organizationId)
    if (!data) return { ok: false, error: "Lead no longer exists" }
    return sendWebhook(webhook, "lead.converted", data)
  }
  return sendWebhook(webhook, "lead.stage_entered", {
    leadId,
    stageId: stage.id,
    stageName: stage.name,
    organizationId,
  })
}

async function sendWebhook(
  webhook: { url: string; secret: string },
  event: string,
  data: unknown
): Promise<JobResult> {
  const body = JSON.stringify({
    version: 1,
    event,
    data,
    timestamp: new Date().toISOString(),
  })
  const signature = hmacSha256Hex(body, webhook.secret)

  try {
    // Re-resolve at delivery time as well as creation time. This closes the
    // DNS-rebinding window and stops a saved URL being used to reach an
    // internal service after its DNS record changes.
    const checkedUrl = await validateWebhookUrl(webhook.url)
    if (!checkedUrl.ok) return { ok: false, error: checkedUrl.message }

    const res = await postToPinnedAddress({
      url: checkedUrl.url,
      address: checkedUrl.address,
      body,
      headers: { "Content-Type": "application/json", "X-LeadHub-Signature": `sha256=${signature}` },
      timeoutMs: 8000,
    })
    if (res.status < 200 || res.status > 299) return { ok: false, error: `Webhook responded with status ${res.status}` }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Webhook request failed" }
  }
}

/** Re-runs a specific failed (or successful) dispatch, reusing its own idempotency key — no duplicate log row, same downstream action retried. */
export async function retryAutomationDispatch(organizationId: string, logId: string, actorId: string): Promise<JobResult> {
  const log = await prisma.automationDispatchLog.findFirst({ where: { id: logId, organizationId } })
  if (!log) return { ok: false, error: "Dispatch log not found" }

  const lead = await prisma.lead.findUnique({
    where: { id: log.leadId },
    select: { id: true, name: true, email: true, phone: true },
  })
  if (!lead) return { ok: false, error: "Lead no longer exists" }

  let result: JobResult
  if (log.actionType === "WEBHOOK" && log.webhookId) {
    const webhook = await prisma.webhook.findFirst({ where: { id: log.webhookId, organizationId } })
    if (!webhook) return { ok: false, error: "Webhook was deleted" }
    const stage = await prisma.pipelineStage.findFirst({ where: { id: webhook.pipelineStageId } })
    result = await sendStageWebhook(
      webhook,
      { id: webhook.pipelineStageId, name: stage?.name ?? "", isWonStage: stage?.isWonStage ?? false },
      lead.id,
      organizationId
    )
  } else if (log.automationRuleId) {
    const rule = await prisma.automationRule.findFirst({ where: { id: log.automationRuleId } })
    if (!rule) return { ok: false, error: "Automation rule was deleted" }
    result =
      rule.actionType === "SEND_EMAIL"
        ? await sendAutomatedEmail(organizationId, lead, rule.config as EmailConfig, actorId)
        : await sendAutomatedWhatsApp(organizationId, lead, rule.config as WhatsAppConfig, actorId)
  } else {
    return { ok: false, error: "Nothing to retry" }
  }

  await prisma.automationDispatchLog.update({
    where: { id: log.id },
    data: {
      status: result.ok ? "SUCCESS" : "FAILED",
      attempts: { increment: 1 },
      lastError: result.ok ? null : (result.error ?? "Unknown error"),
    },
  })
  return result
}
