import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { phoneLookupForms } from "@/lib/phone"
import { describeWhatsAppError } from "@/lib/whatsapp/errors"
import { nextMessageStatus, parseWebhook, type InboundMessage, type StatusUpdate } from "@/lib/whatsapp/webhook"
import { flagNotOnWhatsApp } from "@/lib/whatsapp/contact-flags"
import { ingestNormalizedLeads } from "@/lib/ingest"
import { notify } from "@/lib/notifications"
import { categoryFromMeta, statusFromMeta } from "@/lib/whatsapp/templates"
import { assignUnowned } from "@/lib/lead-assignment"
import { markAwaitingReply } from "@/lib/lead-reply"
import { logLeadEvent } from "@/lib/lead-events"
import { holdLeadAutomation } from "@/lib/journeys/hold"
import { wakeLead } from "@/lib/dormant"
import { sendWhatsAppText } from "@/lib/whatsapp/service"
import { classifyReply } from "@/lib/whatsapp/opt-out-rules"
import { applyStartReply, applyStopReply } from "@/lib/whatsapp/opt-out"
import { getPhoneNumber } from "@/lib/whatsapp/client"
import { tokenFor } from "@/lib/whatsapp/account"
import { eventKind } from "@/lib/whatsapp/number-health"
import { forgetHealth } from "@/lib/whatsapp/health-service"
import { claimForNumberOwner, numberFor } from "@/lib/whatsapp/routing-service"
import { describeOpening, nextOpeningAt, parseBusinessHours, renderAfterHoursReply } from "@/lib/business-hours"

const KEEP_EVENTS_DAYS = 14
let lastPrune = 0

async function leadIdFor(organizationId: string, e164: string): Promise<string | null> {
  const lead = await prisma.lead.findFirst({ where: { organizationId, phone: { in: phoneLookupForms(e164) } }, orderBy: { receivedAt: "asc" }, select: { id: true } })
  return lead?.id ?? null
}

/** Who should hear about a new message: the person the lead is assigned to, or, when nobody owns it yet, the owners and admins. */
async function notifyInbound(organizationId: string, leadId: string, name: string, preview: string | null, created: boolean) {
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { assignedToId: true } })
  const recipients = lead?.assignedToId
    ? [lead.assignedToId]
    : (await prisma.membership.findMany({ where: { organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })).map((row) => row.userId)
  await Promise.all(
    recipients.map((recipientId) =>
      notify({
        recipientId,
        organizationId,
        type: created ? "whatsapp_new_lead" : "whatsapp_message",
        priority: "IMPORTANT",
        title: created ? `New WhatsApp enquiry from ${name}` : `${name} wrote on WhatsApp`,
        body: preview ? preview.slice(0, 140) : "Sent a message.",
        href: `/dashboard/calls/${leadId}`,
        dedupeKey: `wa-in:${leadId}:${recipientId}`,
      }),
    ),
  )
}

const AFTER_HOURS_COOLDOWN_MS = 12 * 3_600_000
/** A message older than this is a replay of something we already handled, not a customer waiting right now. */
const FRESH_MS = 10 * 60_000

/** While the team is closed, tell the customer when someone will answer. At most once per customer per night. */
async function sendAfterHoursReply(input: { organizationId: string; accountId: string; contactId: string; phone: string; leadId: string; at: Date }) {
  if (Date.now() - input.at.getTime() > FRESH_MS) return
  const org = await prisma.organization.findUnique({ where: { id: input.organizationId }, select: { name: true, afterHoursReplyEnabled: true, afterHoursReplyText: true, businessHours: true, timezone: true } })
  if (!org?.afterHoursReplyEnabled) return
  const hours = parseBusinessHours(org.businessHours)
  const opening = nextOpeningAt(hours, org.timezone, input.at)
  if (!hours || !opening) return
  // Claim the right to reply before sending, so two messages arriving together cause one reply.
  const claimed = await prisma.whatsAppContact.updateMany({
    where: { id: input.contactId, OR: [{ lastAutoReplyAt: null }, { lastAutoReplyAt: { lt: new Date(Date.now() - AFTER_HOURS_COOLDOWN_MS) } }] },
    data: { lastAutoReplyAt: new Date() },
  })
  if (claimed.count === 0) return
  const text = renderAfterHoursReply(org.afterHoursReplyText, { company: org.name, opens: describeOpening(opening, input.at, org.timezone) })
  const result = await sendWhatsAppText({ organizationId: input.organizationId, accountId: input.accountId, to: input.phone, text, leadId: input.leadId, sentById: null })
  if (result.ok) await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "AFTER_HOURS_REPLY", summary: "Sent the automatic “we are closed” reply" })
}

/** Someone wrote to a campaigns-only number. Tell them once where the team answers, so the chat moves to the support number. */
async function pointToSupportNumber(input: { organizationId: string; accountId: string; phone: string; leadId: string; at: Date }) {
  if (Date.now() - input.at.getTime() > FRESH_MS) return
  const account = await prisma.whatsAppAccount.findUnique({ where: { id: input.accountId }, select: { role: true, pointToSupport: true } })
  if (!account || account.role !== "CAMPAIGNS" || !account.pointToSupport) return
  const support = await numberFor(input.organizationId, "SUPPORT")
  if (!support || support.id === input.accountId) return
  const already = await prisma.whatsAppMessage.count({ where: { organizationId: input.organizationId, accountId: input.accountId, contactPhone: input.phone, direction: "OUTBOUND", kind: "TEXT", body: { contains: "wa.me/" }, createdAt: { gte: new Date(Date.now() - 24 * 3_600_000) } } })
  if (already > 0) return
  const digits = support.displayPhone.replace(/\D/g, "")
  if (digits.length < 8) return
  const text = `Thanks for your message. Our team answers chats on ${support.displayPhone}. Message us there: https://wa.me/${digits}`
  const result = await sendWhatsAppText({ organizationId: input.organizationId, accountId: input.accountId, to: input.phone, text, leadId: input.leadId, sentById: null })
  if (result.ok) await logLeadEvent({ organizationId: input.organizationId, leadId: input.leadId, type: "AFTER_HOURS_REPLY", summary: "Sent the link to the support number (they wrote to the campaign number)" })
}

async function storeInbound(accountId: string, organizationId: string, message: InboundMessage) {
  // The contact row comes first: it holds "blocked", and it makes two messages arriving together agree on one person.
  const contact = await prisma.whatsAppContact.upsert({
    where: { organizationId_phone: { organizationId, phone: message.from } },
    create: { organizationId, phone: message.from, profileName: message.profileName },
    update: message.profileName ? { profileName: message.profileName } : {},
  })
  const blocked = Boolean(contact.blockedAt)
  let leadId = blocked ? null : await leadIdFor(organizationId, message.from)
  let createdLead = false
  if (!blocked && !leadId) {
    // Somebody we do not know wrote first. They become a lead that waits in the Leads list, outside every pipeline.
    const result = await ingestNormalizedLeads({
      organizationId,
      source: { type: "WHATSAPP", name: "WhatsApp" },
      leads: [{ externalId: null, name: message.profileName, email: null, phone: message.from, data: message.body ? { first_message: message.body.slice(0, 500) } : {} }],
    })
    leadId = result.ids[0] ?? (await leadIdFor(organizationId, message.from))
    createdLead = result.created > 0
  }
  try {
    await prisma.whatsAppMessage.create({
      data: {
        organizationId,
        accountId,
        leadId,
        contactPhone: message.from,
        contactName: message.profileName,
        direction: "INBOUND",
        kind: message.kind,
        body: message.body,
        mediaId: message.mediaId,
        mediaMime: message.mediaMime,
        waMessageId: message.waMessageId,
        status: "RECEIVED",
        sentAt: message.at,
        createdAt: message.at,
      },
    })
  } catch (error) {
    // Meta sends the same webhook again if we were slow to answer. The message is already stored, so this is not a problem.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false
    throw error
  }
  // Writing to us opens the 24-hour window and proves the number has WhatsApp.
  await prisma.whatsAppContact.update({ where: { id: contact.id }, data: { lastInboundAt: message.at, notOnWhatsAppAt: null } })
  // STOP and START are answered by the system, not by a person, so they start no reply clock and ask nobody to answer.
  const reply = message.kind === "REACTION" ? null : classifyReply(message.body)
  if (reply === "stop") {
    await applyStopReply({ organizationId, accountId, phone: message.from, leadId, name: message.profileName })
    return true
  }
  if (reply === "start" && (await applyStartReply({ organizationId, accountId, phone: message.from, leadId, name: message.profileName }))) return true
  if (leadId) {
    // Someone wrote to a team member's own number: that member answers, so they become the owner of a lead nobody owns yet.
    const claimedBy = await claimForNumberOwner(organizationId, accountId, leadId).catch((error) => { console.error("number_owner_claim_failed", error); return null })
    if (claimedBy) await logLeadEvent({ organizationId, leadId, type: "ASSIGNED", ownerId: claimedBy, summary: "Assigned to the person whose WhatsApp number the customer wrote to" }).catch(() => undefined)
    // An existing lead with no owner gets one now, so the note below reaches a person rather than only the managers.
    await assignUnowned(organizationId, [leadId]).catch((error) => console.error("auto_assign_failed", error))
    // A reaction (a thumbs-up) is not a question, so it does not start a reply clock.
    // An inactive lead that writes is active again.
    if (message.kind !== "REACTION") await wakeLead({ organizationId, leadId, reason: "wrote_back" }).catch((error) => console.error("wake_failed", error))
    // The customer wrote back, so a person should answer. Journeys step aside, except for someone who has only just arrived: their first message must not cancel the welcome they are about to get.
    if (message.kind !== "REACTION" && !createdLead) await holdLeadAutomation({ organizationId, leadId, reason: "customer_replied" }).catch((error) => console.error("hold_failed", error))
    const { closed } = message.kind === "REACTION" ? { closed: false } : await markAwaitingReply({ organizationId, leadId, at: message.at })
    if (closed) await sendAfterHoursReply({ organizationId, accountId, contactId: contact.id, phone: message.from, leadId, at: message.at }).catch((error) => console.error("after_hours_reply_failed", error))
    await notifyInbound(organizationId, leadId, message.profileName ?? message.from, message.body, createdLead)
    if (message.kind !== "REACTION") await pointToSupportNumber({ organizationId, accountId, phone: message.from, leadId, at: message.at }).catch((error) => console.error("support_pointer_failed", error))
  }
  return true
}

async function applyStatus(update: StatusUpdate) {
  const message = await prisma.whatsAppMessage.findUnique({ where: { waMessageId: update.waMessageId } })
  // A message sent from Meta's own test panel was never recorded here, so there is nothing to update.
  if (!message) return false
  const next = nextMessageStatus(message.status, update.status)
  const data: Prisma.WhatsAppMessageUpdateInput = {}
  if (next !== message.status) data.status = next
  if (update.status === "sent" && !message.sentAt) data.sentAt = update.at
  if (update.status === "delivered" && !message.deliveredAt) data.deliveredAt = update.at
  if (update.status === "read" && !message.readAt) {
    data.readAt = update.at
    if (!message.deliveredAt) data.deliveredAt = update.at
  }
  if (update.pricingCategory) data.pricingCategory = update.pricingCategory
  if (update.billable !== null) data.billable = update.billable
  if (update.status === "failed" && message.status !== "READ") {
    const info = describeWhatsAppError(update.error?.code, update.error?.message)
    data.failedAt = update.at
    data.errorCode = update.error?.code ?? null
    data.errorMessage = info.message.slice(0, 500)
    if (info.kind === "not_on_whatsapp") {
      await flagNotOnWhatsApp(message.organizationId, message.contactPhone)
    }
  }
  if (Object.keys(data).length > 0) await prisma.whatsAppMessage.update({ where: { id: message.id }, data })
  await mirrorToJourney(update, data.errorMessage as string | undefined)
  return true
}

/** A journey's WhatsApp step wants to know whether its message was delivered and read, the way an email step knows about opens. */
async function mirrorToJourney(update: StatusUpdate, errorMessage: string | undefined) {
  if (update.status !== "delivered" && update.status !== "read" && update.status !== "failed") return
  const journeyMessage = await prisma.journeyMessage.findFirst({ where: { channel: "WHATSAPP", providerId: update.waMessageId }, select: { id: true } })
  if (!journeyMessage) return
  const type = update.status === "delivered" ? "DELIVERED" : update.status === "read" ? "OPENED" : "FAILED"
  await prisma.journeyMessageEvent.createMany({ data: [{ messageId: journeyMessage.id, type, providerEventId: `${update.waMessageId}:${update.status}`, occurredAt: update.at }], skipDuplicates: true })
  if (update.status === "failed") await prisma.journeyMessage.update({ where: { id: journeyMessage.id }, data: { status: "FAILED", lastError: errorMessage?.slice(0, 500) ?? "Delivery failed" } })
}

/** Asks Meta for the number's current quality rating, since the quality update itself only says what changed. A failure leaves the old rating. */
async function refreshQuality(accountId: string) {
  try {
    const account = await prisma.whatsAppAccount.findUnique({ where: { id: accountId } })
    const token = account ? tokenFor(account) : null
    if (!account || !token) return
    const info = await getPhoneNumber(token, account.phoneNumberId)
    if (info.ok && info.data.quality_rating) await prisma.whatsAppAccount.update({ where: { id: accountId }, data: { qualityRating: info.data.quality_rating, ...(info.data.messaging_limit_tier ? { messagingTier: info.data.messaging_limit_tier } : {}) } })
    forgetHealth(account.organizationId)
  } catch (error) {
    console.error(JSON.stringify({ event: "quality_refresh_failed", error: error instanceof Error ? error.message : "unknown" }))
  }
}

async function warnManagers(accountId: string) {
  const account = await prisma.whatsAppAccount.findUnique({ where: { id: accountId }, select: { organizationId: true } })
  if (!account) return
  const day = new Date().toISOString().slice(0, 10)
  const managers = await prisma.membership.findMany({ where: { organizationId: account.organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
  await Promise.all(managers.map(({ userId }) => notify({
    recipientId: userId,
    organizationId: account.organizationId,
    type: "WHATSAPP_NUMBER_HEALTH",
    priority: "IMPORTANT",
    title: "Meta flagged your WhatsApp number",
    body: "People may be blocking or reporting your messages. Send fewer offers, and only to people who asked for them. See Number health in WhatsApp settings.",
    href: "/dashboard/whatsapp/settings",
    dedupeKey: `wa-health:${accountId}:${day}:${userId}`,
  })))
}

/** Meta tells us when it approves, rejects or pauses a template, or moves it to another category. */
async function applyTemplateUpdate(field: string, value: Record<string, unknown>) {
  const metaId = String(value.message_template_id ?? "")
  if (!metaId) return
  const template = await prisma.whatsAppTemplate.findFirst({ where: { metaTemplateId: metaId } })
  if (!template) return
  if (field === "message_template_status_update") {
    const status = statusFromMeta(value.event)
    if (!status) return
    const reason = typeof value.reason === "string" && value.reason && value.reason.toUpperCase() !== "NONE" ? value.reason.slice(0, 300) : null
    const changed = status !== template.status
    await prisma.whatsAppTemplate.update({ where: { id: template.id }, data: { status, rejectedReason: status === "REJECTED" || status === "PAUSED" || status === "DISABLED" ? reason : null, decidedAt: status === "PENDING" ? null : new Date() } })
    if (changed && status !== "PENDING") {
      const managers = await prisma.membership.findMany({ where: { organizationId: template.organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
      const verb = status === "APPROVED" ? "was approved" : status === "REJECTED" ? "was rejected" : status === "PAUSED" ? "was paused by Meta" : "was disabled by Meta"
      await Promise.all(managers.map(({ userId }) => notify({
        recipientId: userId,
        organizationId: template.organizationId,
        type: "whatsapp_template",
        priority: status === "APPROVED" ? "NORMAL" : "IMPORTANT",
        title: `Template “${template.name}” ${verb}`,
        body: status === "APPROVED" ? "You can now use it in chats." : (reason ?? "Open it to read what Meta said."),
        href: "/dashboard/whatsapp/templates",
        dedupeKey: `wa-template:${template.id}:${status}:${userId}`,
      })))
    }
  } else if (field === "template_category_update") {
    const category = categoryFromMeta(value.new_category)
    if (category) await prisma.whatsAppTemplate.update({ where: { id: template.id }, data: { category } })
  } else {
    const score = typeof value.new_quality_score === "string" ? value.new_quality_score : null
    if (score) await prisma.whatsAppTemplate.update({ where: { id: template.id }, data: { qualityScore: score } })
  }
}

export type ProcessSummary = { messages: number; statuses: number; ignored: number }

/** Applies one verified webhook: stores what people wrote, and moves our sent messages forward as Meta reports on them. Safe to run twice on the same payload. */
export async function processWebhook(payload: unknown): Promise<ProcessSummary> {
  const parsed = parseWebhook(payload)
  const summary: ProcessSummary = { messages: 0, statuses: 0, ignored: 0 }
  const accounts = new Map<string, { id: string; organizationId: string } | null>()
  const accountFor = async (phoneNumberId: string) => {
    if (!accounts.has(phoneNumberId)) {
      const account = await prisma.whatsAppAccount.findUnique({ where: { phoneNumberId }, select: { id: true, organizationId: true } })
      accounts.set(phoneNumberId, account)
      if (account) await prisma.whatsAppAccount.update({ where: { id: account.id }, data: { lastWebhookAt: new Date() } })
    }
    return accounts.get(phoneNumberId) ?? null
  }

  for (const message of parsed.messages) {
    const account = await accountFor(message.phoneNumberId)
    if (!account) { summary.ignored++; continue }
    if (await storeInbound(account.id, account.organizationId, message)) summary.messages++
  }
  for (const status of parsed.statuses) {
    const account = await accountFor(status.phoneNumberId)
    if (!account) { summary.ignored++; continue }
    if (await applyStatus(status)) summary.statuses++
    else summary.ignored++
  }
  for (const change of parsed.others) {
    if (change.field === "message_template_status_update" || change.field === "template_category_update" || change.field === "message_template_quality_update") {
      await applyTemplateUpdate(change.field, change.value)
      continue
    }
    if (change.field !== "phone_number_quality_update") continue
    const limit = typeof change.value.current_limit === "string" ? change.value.current_limit : null
    const event = typeof change.value.event === "string" ? change.value.event.toUpperCase().slice(0, 30) : null
    if (!limit && !event) continue
    // Meta names the number, not its id, in this update, so find it through the account and the digits of its phone number.
    const digits = typeof change.value.display_phone_number === "string" ? change.value.display_phone_number.replace(/\D/g, "") : null
    const candidates = await prisma.whatsAppAccount.findMany({ where: change.phoneNumberId ? { phoneNumberId: change.phoneNumberId } : change.wabaId ? { wabaId: change.wabaId } : { id: "none" }, select: { id: true, displayPhone: true } })
    for (const account of candidates) {
      if (digits && account.displayPhone.replace(/\D/g, "") !== digits) continue
      await prisma.whatsAppAccount.update({ where: { id: account.id }, data: { ...(limit ? { messagingTier: limit } : {}), ...(event ? { healthEvent: event, healthEventAt: new Date() } : {}) } })
      await refreshQuality(account.id)
      if (event && (eventKind(event) === "FLAGGED" || eventKind(event) === "DOWNGRADE")) await warnManagers(account.id)
    }
  }

  // Keep the raw log short. Once an hour, drop what is older than two weeks.
  if (Date.now() - lastPrune > 3_600_000) {
    lastPrune = Date.now()
    await prisma.whatsAppWebhookEvent.deleteMany({ where: { receivedAt: { lt: new Date(Date.now() - KEEP_EVENTS_DAYS * 86_400_000) } } })
  }
  return summary
}
