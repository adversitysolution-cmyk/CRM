import "server-only"
import { prisma } from "@/lib/db"
import { hasFeature, limitOf } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { isOpenAt, nextOpeningAt, parseBusinessHours } from "@/lib/business-hours"
import { leadPhoneE164 } from "@/lib/whatsapp/lead-chat"
import { tokenFor } from "@/lib/whatsapp/account"
import { sendWhatsAppTemplate } from "@/lib/whatsapp/service"
import { marketingCapReached, marketingPaused, recentMarketingFor } from "@/lib/whatsapp/health-service"
import { loadPurchaseTokens } from "@/lib/after-sales"
import { monthlyUsage } from "@/lib/whatsapp/campaign-service"
import { buildSendComponents, renderBody, type TemplateContent } from "@/lib/whatsapp/templates"
import { purchaseTokensIn, resolveTemplateValues } from "@/lib/journeys/whatsapp-rules"
import { numberFor } from "@/lib/whatsapp/routing-service"
import type { Enrollment, Lead, StepResult } from "@/lib/journeys/engine"
import type { JourneyNode } from "@/lib/journeys/graph"

const DAILY_WHATSAPP_LIMIT = () => Math.max(1, Number(process.env.JOURNEY_DAILY_WHATSAPP_LIMIT) || 500)
/** A lead is not messaged on WhatsApp by two journeys within this long, so automation never sounds like a flood. */
const MIN_GAP_BETWEEN_MESSAGES_MS = 4 * 3600_000
const TRANSIENT = /too many|try again|did not answer|could not reach/i

/**
 * Sends one approved template to the lead. Everything that could make a message unwelcome or unaffordable is checked here,
 * in the order a person would worry about it: is it allowed, does this person want it, is it a sensible hour, is there money and room.
 * Each outcome is one of: send it, leave the journey with a reason, try again later, or fail so someone looks at it.
 */
export async function executeWhatsApp(enrollment: Enrollment, lead: Lead, node: JourneyNode): Promise<StepResult> {
  const config = node.config as { templateId?: string; values?: Record<string, string> }
  if (!config.templateId) return { kind: "fail", error: "This WhatsApp step has no template chosen" }

  // A person may have taken over a moment ago. Look again right before sending, not only when the step was picked up.
  const fresh = await prisma.journeyEnrollment.findUnique({ where: { id: enrollment.id }, select: { status: true } })
  if (!fresh || !["ACTIVE", "WAITING"].includes(fresh.status)) return { kind: "defer", minutes: 5 }

  const existing = await prisma.journeyMessage.findUnique({ where: { enrollmentId_nodeId: { enrollmentId: enrollment.id, nodeId: node.id } }, select: { id: true, status: true } })
  if (existing?.status === "SENT") return { kind: "advance", handle: "default", outcome: "already_sent" }
  // A QUEUED row left behind means a worker died around the send. It may or may not have gone out, so never resend by itself.
  if (existing?.status === "QUEUED") return { kind: "fail", error: "Delivery outcome unknown; review before retrying" }

  const organization = await prisma.organization.findUnique({ where: { id: enrollment.organizationId }, include: { planVersion: { include: { plan: true } } } })
  if (!organization) return { kind: "fail", error: "The workspace no longer exists" }
  const entitlements = entitlementsOf(organization)
  if (!hasFeature(entitlements, "WHATSAPP") || !hasFeature(entitlements, "WA_JOURNEYS")) return { kind: "fail", error: "The current plan does not include WhatsApp in journeys" }

  // Offers go out from the campaign number; service messages (utility) from the support number. Templates belong to the Meta business account, so either can send them.
  const template = await prisma.whatsAppTemplate.findFirst({ where: { id: config.templateId, organizationId: organization.id, status: "APPROVED" }, include: { account: { select: { wabaId: true } } } })
  if (!template) return { kind: "fail", error: "The WhatsApp template is not approved, or was removed" }
  const account = await numberFor(organization.id, template.category === "MARKETING" ? "CAMPAIGN" : "SUPPORT", { userId: lead.assignedToId })
  if (!account || account.status !== "CONNECTED" || !tokenFor(account)) return { kind: "fail", error: "No WhatsApp number is connected, or it needs attention" }

  const phone = leadPhoneE164(lead.phone, organization.timezone)
  if (!phone) return { kind: "exit", reason: "no_phone" }
  const contact = await prisma.whatsAppContact.findUnique({ where: { organizationId_phone: { organizationId: organization.id, phone } } })
  if (contact?.blockedAt) return { kind: "exit", reason: "no_whatsapp" }
  if (contact?.optOutAt) return { kind: "exit", reason: "opted_out" }
  if (contact?.notOnWhatsAppAt) return { kind: "exit", reason: "no_whatsapp" }

  if (account.wabaId !== template.account.wabaId) return { kind: "fail", error: "The template belongs to a different WhatsApp business account than the number that would send it" }
  const content = template.content as unknown as TemplateContent
  if (content.unsupported) return { kind: "fail", error: `LeadHub cannot send this template yet: ${content.unsupported}` }

  // Offers need the person's agreement, or that they wrote to us first. Service messages (utility) do not.
  if (template.category === "MARKETING" && !contact?.optInAt && !contact?.lastInboundAt) return { kind: "exit", reason: "no_permission" }

  // Not at 3 am. When working hours are set, wait for them, the same as a person would.
  const hours = parseBusinessHours(organization.businessHours)
  const now = new Date()
  if (hours && !isOpenAt(hours, organization.timezone, now)) {
    const opening = nextOpeningAt(hours, organization.timezone, now)
    if (opening) return { kind: "defer", minutes: Math.max(1, Math.ceil((opening.getTime() - now.getTime()) / 60_000)) }
  }

  if (!existing || existing.status === "FAILED") {
    const [sentToday, recentToLead] = await Promise.all([
      prisma.journeyMessage.count({ where: { organizationId: organization.id, channel: "WHATSAPP", status: "SENT", sentAt: { gte: new Date(now.getTime() - 24 * 3600_000) } } }),
      prisma.journeyMessage.count({ where: { organizationId: organization.id, channel: "WHATSAPP", enrollmentId: { not: enrollment.id }, toAddress: phone, status: "SENT", sentAt: { gte: new Date(now.getTime() - MIN_GAP_BETWEEN_MESSAGES_MS) } } }),
    ])
    if (sentToday >= DAILY_WHATSAPP_LIMIT()) return { kind: "defer", minutes: 30 }
    if (recentToLead > 0) return { kind: "defer", minutes: 60 }
  }

  // Offers wait while the number is being protected, and one person never gets a pile of them in a week. Service messages are not held back.
  if (template.category === "MARKETING" && (!existing || existing.status === "FAILED")) {
    if (await marketingPaused(organization.id, account.id)) return { kind: "defer", minutes: 360 }
    if (marketingCapReached(await recentMarketingFor(organization.id, phone))) return { kind: "defer", minutes: 720 }
  }

  if (template.category === "MARKETING") {
    const limit = limitOf(entitlements, "waMarketingPerMonth")
    if (limit !== null && (await monthlyUsage(organization)).marketing >= limit) return { kind: "fail", error: "The plan's monthly limit for marketing messages is used up" }
  }

  const needsPurchase = Object.values(config.values ?? {}).some((text) => purchaseTokensIn(text).length > 0)
  const purchase = needsPurchase ? await loadPurchaseTokens({ organizationId: organization.id, leadId: lead.id, timeZone: organization.timezone, reviewUrl: organization.reviewUrl }) : null
  const values = resolveTemplateValues(content.variables ?? [], config.values, { name: lead.name, company: organization.name, purchase: purchase ?? undefined })
  const built = buildSendComponents(content, values)
  if (!built.ok) return { kind: "fail", error: built.message }

  const message = existing ?? await prisma.journeyMessage.create({ data: { organizationId: organization.id, enrollmentId: enrollment.id, nodeId: node.id, channel: "WHATSAPP", toAddress: phone, subject: template.name, status: "QUEUED" } })
  if (existing) await prisma.journeyMessage.update({ where: { id: message.id }, data: { status: "QUEUED", lastError: null } })

  const result = await sendWhatsAppTemplate({ organizationId: organization.id, accountId: account.id, to: phone, leadId: lead.id, sentById: null, name: template.name, language: template.language, components: built.components, preview: renderBody(content, values) })
  if (result.ok) {
    await prisma.$transaction([
      prisma.journeyMessage.update({ where: { id: message.id }, data: { status: "SENT", sentAt: new Date(), providerId: result.message.waMessageId, lastError: null } }),
      prisma.journeyMessageEvent.create({ data: { messageId: message.id, type: "SENT", occurredAt: new Date() } }),
    ])
    return { kind: "advance", handle: "default" }
  }
  await prisma.journeyMessage.update({ where: { id: message.id }, data: { status: "FAILED", lastError: result.message.slice(0, 500) } })
  await prisma.journeyMessageEvent.create({ data: { messageId: message.id, type: "FAILED", occurredAt: new Date() } })
  if (result.code === "NOT_ON_WHATSAPP") return { kind: "exit", reason: "no_whatsapp" }
  if (result.code === "FAILED" && TRANSIENT.test(result.message)) return { kind: "fail", error: result.message.slice(0, 500), retryInMinutes: 5 * Math.max(1, enrollment.attempts) }
  return { kind: "fail", error: result.message.slice(0, 500) }
}
