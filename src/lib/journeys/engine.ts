import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { sendMail } from "@/lib/mailer"
import { notifyOrganizationRoles } from "@/lib/notifications"
import { composeJourneyEmail } from "@/lib/journeys/compose"
import { countEngagementClicks } from "@/lib/journeys/engagement"
import { evaluateCondition, needsClickCount, needsClickHistory, neededSignals } from "@/lib/journeys/conditions"
import { executeWhatsApp } from "@/lib/journeys/whatsapp-step"
import { executeCallTask } from "@/lib/journeys/call-task"
import { executeMarkInterest, journeyClicks } from "@/lib/journeys/interest"
import { startNurtureAfter } from "@/lib/journeys/plan-routing"
import { durationMinutes, emailClickMode, emailConfigSchema, parseStoredGraph, type JourneyGraph, type JourneyNode, type OutputHandle } from "@/lib/journeys/graph"

const BATCH = 50
const CLAIM_TTL_MS = 10 * 60_000
const MAX_ATTEMPTS = 3
const MAX_STEPS_PER_RUN = 25
// Sending limits, so one journey (or several) can never flood a workspace's mail provider or a single lead.
const DAILY_EMAIL_LIMIT = () => Math.max(1, Number(process.env.JOURNEY_DAILY_EMAIL_LIMIT) || 1000)
const MIN_GAP_BETWEEN_EMAILS_MS = 6 * 3600_000
const CLOSED_STAGES = ["CONVERTED", "NOT_INTERESTED", "LOST"] as const

export type Lead = { id: string; name: string | null; email: string | null; stage: string; stageId: string | null; pipelineId: string | null; barrier: string | null; sourceId: string | null; assignedToId: string | null; phone: string | null; value: { toNumber(): number } | null; data: unknown }
export type Enrollment = {
  id: string; organizationId: string; journeyId: string; leadId: string; enrolledAt: Date; resumedAt: Date | null; attempts: number
  currentNodeId: string | null; waitingMessageId: string | null; nextRunAt: Date | null
  journey: { name: string }
}
export type StepResult =
  | { kind: "advance"; handle: OutputHandle; delayMinutes?: number; outcome?: string }
  | { kind: "wait_click"; until: Date; messageId: string }
  | { kind: "complete" }
  | { kind: "exit"; reason: string }
  | { kind: "defer"; minutes: number }
  | { kind: "fail"; error: string; retryInMinutes?: number }

const clean = (value: string) => value.replace(/[\r\n]+/g, " ").trim()

function nextNodeId(graph: JourneyGraph, nodeId: string, handle: OutputHandle) {
  return graph.edges.find((edge) => edge.source === nodeId && edge.sourceHandle === handle)?.target ?? null
}

/** Why a lead should leave the journey now, if at all. */
async function exitReason(enrollment: Enrollment, lead: Lead, startedOnStage: boolean): Promise<string | null> {
  if ((CLOSED_STAGES as readonly string[]).includes(lead.stage)) {
    // A journey that starts when a lead enters a stage (e.g. "Converted → onboarding")
    // must not end because of that very stage; only a later move counts.
    if (!startedOnStage) return "lead_closed"
    const moved = await prisma.leadStageChange.findFirst({ where: { leadId: lead.id, createdAt: { gt: enrollment.enrolledAt } }, select: { id: true } })
    if (moved) return "lead_closed"
  }
  // Someone who resumed a journey on hold has already seen those calls and meetings; only later ones count.
  const since = enrollment.resumedAt && enrollment.resumedAt > enrollment.enrolledAt ? enrollment.resumedAt : enrollment.enrolledAt
  const [call, booking] = await Promise.all([
    prisma.callLog.findFirst({ where: { leadId: lead.id, createdAt: { gte: since } }, select: { id: true } }),
    prisma.meetingBooking.findFirst({ where: { leadId: lead.id, status: { not: "CANCELLED" }, createdAt: { gte: since } }, select: { id: true } }),
  ])
  if (call) return "call_logged"
  if (booking) return "meeting_booked"
  return null
}

/** How many real clicks this message has had (scanner clicks excluded; in "main" mode only the chosen link counts). */
async function engagedClicks(messageId: string, clickMode: "main" | "any"): Promise<number> {
  const message = await prisma.journeyMessage.findUnique({ where: { id: messageId }, select: { sentAt: true, trackedUrl: true } })
  if (!message) return 0
  const clicks = await prisma.journeyMessageEvent.findMany({ where: { messageId, type: "CLICKED" }, select: { url: true, occurredAt: true }, take: 200 })
  return countEngagementClicks({ clickMode, trackedUrl: message.trackedUrl, sentAt: message.sentAt, clicks })
}

async function hasEngaged(messageId: string, clickMode: "main" | "any"): Promise<boolean> {
  return (await engagedClicks(messageId, clickMode)) > 0
}

async function executeEmail(enrollment: Enrollment, lead: Lead, node: JourneyNode): Promise<StepResult> {
  const parsed = emailConfigSchema.safeParse(node.config)
  const config = parsed.success ? parsed.data : null
  if (!config?.html || !config.subject || !config.senderId) return { kind: "fail", error: "This email step is not fully set up" }
  const address = lead.email?.trim()
  if (!address) return { kind: "exit", reason: "no_email" }
  const normalized = address.toLowerCase()
  const [suppressed, consent] = await Promise.all([
    prisma.campaignSuppression.findUnique({ where: { organizationId_emailNormalized: { organizationId: enrollment.organizationId, emailNormalized: normalized } }, select: { id: true } }),
    prisma.emailConsent.findUnique({ where: { organizationId_emailNormalized: { organizationId: enrollment.organizationId, emailNormalized: normalized } }, select: { status: true } }),
  ])
  // Marketing needs confirmed consent. A reply to the person's own form submission
  // (e.g. a thank-you) may go to someone whose consent is still pending, but never
  // to anyone who unsubscribed, bounced or complained.
  const blocked = config.purpose === "response" ? !!suppressed || consent?.status === "UNSUBSCRIBED" : !!suppressed || (!!consent && consent.status !== "SUBSCRIBED")
  if (blocked) return { kind: "exit", reason: "unsubscribed" }
  const sender = await prisma.campaignSender.findFirst({ where: { id: config.senderId, organizationId: enrollment.organizationId, verifiedAt: { not: null } } })
  if (!sender) return { kind: "fail", error: "The sender is no longer verified" }

  // Don't send a message that was already sent or is mid-flight; only new sends are rate-limited.
  const existing = await prisma.journeyMessage.findUnique({ where: { enrollmentId_nodeId: { enrollmentId: enrollment.id, nodeId: node.id } }, select: { status: true } })
  if (!existing || existing.status === "FAILED") {
    const now = Date.now()
    const [sentToday, recentToLead] = await Promise.all([
      prisma.journeyMessage.count({ where: { organizationId: enrollment.organizationId, status: "SENT", sentAt: { gte: new Date(now - 24 * 3600_000) } } }),
      prisma.journeyMessage.count({ where: { organizationId: enrollment.organizationId, enrollmentId: { not: enrollment.id }, toAddress: { equals: address, mode: "insensitive" }, status: "SENT", sentAt: { gte: new Date(now - MIN_GAP_BETWEEN_EMAILS_MS) } } }),
    ])
    if (sentToday >= DAILY_EMAIL_LIMIT()) return { kind: "defer", minutes: 30 }
    if (recentToLead > 0) return { kind: "defer", minutes: 60 }
  }

  let message = await prisma.journeyMessage.findUnique({ where: { enrollmentId_nodeId: { enrollmentId: enrollment.id, nodeId: node.id } } })
  if (message?.status === "SENT") return { kind: "advance", handle: "default", outcome: "already_sent" }
  // A QUEUED row left behind means a worker died around the SMTP call. The
  // message may or may not have gone out, so never resend automatically.
  if (message?.status === "QUEUED") return { kind: "fail", error: "Delivery outcome unknown; review before retrying" }
  const clickMode = config.clickMode ?? "main"
  if (!message) {
    message = await prisma.journeyMessage.create({ data: {
      organizationId: enrollment.organizationId, enrollmentId: enrollment.id, nodeId: node.id, channel: "EMAIL",
      toAddress: address, subject: clean(config.subject), status: "QUEUED", trackedUrl: clickMode === "main" ? config.mainLink ?? null : null,
    } })
  } else {
    await prisma.journeyMessage.update({ where: { id: message.id }, data: { status: "QUEUED", lastError: null } })
  }

  const composed = composeJourneyEmail({ html: config.html, text: config.text ?? "", messageId: message.id, senderName: sender.name })
  const result = await sendMail({
    to: lead.name ? { name: clean(lead.name), address } : address,
    from: { name: clean(sender.name), address: sender.email },
    subject: clean(config.subject),
    html: composed.html,
    text: composed.text,
    headers: {
      "List-Unsubscribe": `<${composed.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  })
  if (result.ok) {
    await prisma.$transaction([
      prisma.journeyMessage.update({ where: { id: message.id }, data: { status: "SENT", sentAt: new Date(), providerId: result.messageId ?? null, lastError: null } }),
      prisma.journeyMessageEvent.create({ data: { messageId: message.id, type: "SENT", occurredAt: new Date() } }),
    ])
    return { kind: "advance", handle: "default" }
  }
  await prisma.journeyMessage.update({ where: { id: message.id }, data: { status: "FAILED", lastError: result.message.slice(0, 500) } })
  await prisma.journeyMessageEvent.create({ data: { messageId: message.id, type: "FAILED", occurredAt: new Date() } })
  if (result.permanent) {
    // The address will never work: stop emailing it from anywhere in this workspace.
    await prisma.campaignSuppression.upsert({
      where: { organizationId_emailNormalized: { organizationId: enrollment.organizationId, emailNormalized: normalized } },
      create: { organizationId: enrollment.organizationId, emailNormalized: normalized, reason: "BOUNCED" }, update: {},
    })
    await prisma.journeyMessageEvent.create({ data: { messageId: message.id, type: "BOUNCED", occurredAt: new Date() } })
    return { kind: "exit", reason: "bounced" }
  }
  if (result.reason === "not_configured") return { kind: "fail", error: result.message }
  return { kind: "fail", error: result.message.slice(0, 500), retryInMinutes: 5 * Math.max(1, enrollment.attempts) }
}

async function executeFollowUp(enrollment: Enrollment, lead: Lead, node: JourneyNode): Promise<StepResult> {
  const note = typeof node.config.note === "string" && node.config.note.trim() ? ` ${node.config.note.trim()}` : ""
  try {
    await prisma.$transaction(async (tx) => {
      await tx.lead.update({ where: { id: lead.id }, data: { needsFollowUpAt: new Date() } })
      await notifyOrganizationRoles(tx, enrollment.organizationId, ["OWNER", "ADMIN"], {
        type: "journey_follow_up",
        priority: "IMPORTANT",
        title: "Lead needs follow-up",
        body: `${lead.name || lead.email || "A lead"} finished the “${enrollment.journey.name}” journey without responding. Assign a telecaller.${note}`.slice(0, 500),
        href: `/dashboard/calls/${lead.id}`,
        dedupeKey: `journey-followup:${enrollment.id}:${node.id}`,
      })
    })
  } catch (error) {
    // A retry after a crash finds the notification already there: that's success.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error
  }
  return { kind: "advance", handle: "default" }
}

async function executeNode(enrollment: Enrollment, lead: Lead, node: JourneyNode, graph: JourneyGraph): Promise<StepResult> {
  switch (node.type) {
    case "action.email": return executeEmail(enrollment, lead, node)
    case "action.whatsapp": return executeWhatsApp(enrollment, lead, node)
    case "action.call_task": return executeCallTask(enrollment, lead, node)
    case "action.follow_up": return executeFollowUp(enrollment, lead, node)
    case "action.mark_interest": return executeMarkInterest(enrollment, lead, node)
    case "action.end": return { kind: "complete" }
    case "rule.condition": {
      const need = neededSignals(node.config)
      const [clicked, linkOpened, visitedSite, replied, interests, purchases, clickUrls] = await Promise.all([
        needsClickHistory(node.config) ? journeyClicked(enrollment.id, graph) : Promise.resolve(false),
        need.linkOpened ? prisma.trackedLink.count({ where: { leadId: lead.id, clickCount: { gt: 0 }, lastClickedAt: { gte: enrollment.enrolledAt } } }).then((n) => n > 0) : Promise.resolve(false),
        need.visitedSite ? prisma.sitePageView.count({ where: { organizationId: enrollment.organizationId, visitor: { leadId: lead.id }, viewedAt: { gte: enrollment.enrolledAt } } }).then((n) => n > 0) : Promise.resolve(false),
        need.replied ? prisma.whatsAppMessage.count({ where: { leadId: lead.id, direction: "INBOUND", createdAt: { gte: enrollment.enrolledAt } } }).then((n) => n > 0) : Promise.resolve(false),
        need.interest ? prisma.leadInterest.findMany({ where: { leadId: lead.id }, select: { productId: true } }) : Promise.resolve([]),
        need.purchased ? prisma.productSale.findMany({ where: { leadId: lead.id }, select: { productId: true } }) : Promise.resolve([]),
        needsClickCount(node.config) ? journeyClicks(enrollment.id).then((clicks) => clicks.map((click) => click.url)) : Promise.resolve([] as string[]),
      ])
      const yes = evaluateCondition(node.config, { lead: { stageId: lead.stageId, sourceId: lead.sourceId, pipelineId: lead.pipelineId, barrier: lead.barrier, assignedToId: lead.assignedToId, phone: lead.phone, email: lead.email, value: lead.value ? lead.value.toNumber() : null, data: lead.data }, clicked, clickUrls, linkOpened, visitedSite, replied, interestProductIds: interests.map((row) => row.productId), purchasedProductIds: purchases.map((row) => row.productId) })
      return { kind: "advance", handle: yes ? "yes" : "no", outcome: yes ? "yes" : "no" }
    }
    case "rule.wait": return { kind: "advance", handle: "default", delayMinutes: durationMinutes(node.config as { amount: number; unit: "minutes" | "hours" | "days" }) }
    case "rule.wait_click": {
      const config = node.config as { amount: number; unit: "minutes" | "hours" | "days"; minClicks?: number }
      const minClicks = Math.max(1, Math.floor(config.minClicks ?? 1))
      const watched = enrollment.waitingMessageId
        ? await prisma.journeyMessage.findUnique({ where: { id: enrollment.waitingMessageId }, select: { id: true, nodeId: true } })
        : await prisma.journeyMessage.findFirst({ where: { enrollmentId: enrollment.id, status: "SENT" }, orderBy: { sentAt: "desc" }, select: { id: true, nodeId: true } })
      if (!watched) return { kind: "advance", handle: "timeout", outcome: "no_email_to_watch" }
      const clickMode = emailClickMode(graph, watched.nodeId)
      const clicks = await engagedClicks(watched.id, clickMode)
      if (clicks >= minClicks) return { kind: "advance", handle: "clicked", outcome: minClicks > 1 ? `clicked_${clicks}x` : "clicked" }
      // Already waiting and nothing qualifying happened: the deadline passed.
      if (enrollment.waitingMessageId) return { kind: "advance", handle: "timeout", outcome: "no_click" }
      return { kind: "wait_click", until: new Date(Date.now() + durationMinutes(config) * 60_000), messageId: watched.id }
    }
    default: return { kind: "advance", handle: "default" } // triggers
  }
}

/** Has this lead really clicked any email sent to them by this journey? */
async function journeyClicked(enrollmentId: string, graph: JourneyGraph): Promise<boolean> {
  const messages = await prisma.journeyMessage.findMany({ where: { enrollmentId, status: "SENT" }, select: { id: true, nodeId: true } })
  for (const message of messages) if (await hasEngaged(message.id, emailClickMode(graph, message.nodeId))) return true
  return false
}

async function logStep(enrollmentId: string, node: JourneyNode, status: "SUCCESS" | "FAILED" | "SKIPPED", suffix: string, outcome?: string, error?: string) {
  await prisma.journeyStepRun.createMany({
    data: [{ enrollmentId, nodeId: node.id, nodeType: node.type, status, outcome: outcome ?? null, error: error?.slice(0, 500) ?? null, idempotencyKey: `${enrollmentId}:${node.id}:${suffix}` }],
    skipDuplicates: true,
  })
}

async function processEnrollment(id: string) {
  const row = await prisma.journeyEnrollment.findUnique({
    where: { id },
    include: { lead: { select: { id: true, name: true, email: true, stage: true, stageId: true, pipelineId: true, barrier: true, sourceId: true, assignedToId: true, phone: true, value: true, data: true } }, version: { select: { graph: true } }, journey: { select: { name: true } } },
  })
  if (!row || !["ACTIVE", "WAITING"].includes(row.status)) return
  const graph = parseStoredGraph(row.version.graph)
  const enrollment: Enrollment = row
  // Guarded so a lead removed by a person mid-run is never brought back to life.
  const persist = (data: Prisma.JourneyEnrollmentUncheckedUpdateInput) => prisma.journeyEnrollment.updateMany({ where: { id, status: { in: ["ACTIVE", "WAITING"] } }, data })

  const leave = await exitReason(enrollment, row.lead, graph.nodes.some((node) => node.type === "trigger.stage"))
  if (leave) { await persist({ status: "EXITED", exitReason: leave, completedAt: new Date(), nextRunAt: null, waitingMessageId: null, claimedAt: null }); return }

  let current = row.currentNodeId
  let waitingMessageId = row.waitingMessageId
  for (let step = 0; step < MAX_STEPS_PER_RUN; step++) {
    const node = graph.nodes.find((item) => item.id === current)
    if (!node) { await persist({ status: "COMPLETED", completedAt: new Date(), nextRunAt: null, waitingMessageId: null, claimedAt: null }); return }
    const result = await executeNode({ ...enrollment, currentNodeId: current, waitingMessageId }, row.lead, node, graph)
    const isResolve = node.type === "rule.wait_click" && !!waitingMessageId
    const suffix = node.type === "rule.wait_click" ? (isResolve || result.kind !== "wait_click" ? "resolve" : "start") : "run"

    if (result.kind === "advance") {
      await logStep(id, node, "SUCCESS", suffix, result.outcome ?? result.handle)
      const next = nextNodeId(graph, node.id, result.handle)
      if (!next) { await persist({ status: "COMPLETED", completedAt: new Date(), nextRunAt: null, waitingMessageId: null, attempts: 0, claimedAt: null }); return }
      current = next; waitingMessageId = null
      const delay = result.delayMinutes ?? 0
      if (delay > 0) { await persist({ status: "ACTIVE", currentNodeId: next, nextRunAt: new Date(Date.now() + delay * 60_000), waitingMessageId: null, attempts: 0, claimedAt: null }); return }
      await persist({ status: "ACTIVE", currentNodeId: next, nextRunAt: new Date(), waitingMessageId: null, attempts: 0 })
      continue
    }
    if (result.kind === "wait_click") {
      await logStep(id, node, "SUCCESS", suffix, "waiting")
      await persist({ status: "WAITING", currentNodeId: node.id, nextRunAt: result.until, waitingMessageId: result.messageId, attempts: 0, claimedAt: null })
      return
    }
    if (result.kind === "defer") {
      // Not a failure: try again later without using up a retry.
      await persist({ nextRunAt: new Date(Date.now() + result.minutes * 60_000), attempts: 0, claimedAt: null })
      return
    }
    if (result.kind === "complete") {
      await logStep(id, node, "SUCCESS", suffix, "completed")
      await persist({ status: "COMPLETED", completedAt: new Date(), nextRunAt: null, waitingMessageId: null, attempts: 0, claimedAt: null })
      return
    }
    if (result.kind === "exit") {
      await logStep(id, node, "SKIPPED", suffix, result.reason)
      await persist({ status: "EXITED", exitReason: result.reason, completedAt: new Date(), nextRunAt: null, waitingMessageId: null, claimedAt: null })
      return
    }
    // fail
    await logStep(id, node, "FAILED", `${suffix}:${enrollment.attempts}`, undefined, result.error)
    if (result.retryInMinutes && enrollment.attempts < MAX_ATTEMPTS) {
      await persist({ lastError: result.error.slice(0, 500), nextRunAt: new Date(Date.now() + result.retryInMinutes * 60_000), claimedAt: null })
    } else {
      await persist({ status: "FAILED", lastError: result.error.slice(0, 500), nextRunAt: null, claimedAt: null })
    }
    return
  }
  // Safety valve: never spin forever in one pass.
  await persist({ currentNodeId: current, nextRunAt: new Date(), claimedAt: null })
}

/** Called by the cron: claims due enrollments of ACTIVE journeys and advances each. */
export async function runDueEnrollments(max = BATCH, options: { onlyOrganizationId?: string } = {}) {
  const now = new Date()
  const staleClaim = new Date(now.getTime() - CLAIM_TTL_MS)
  const due = await prisma.journeyEnrollment.findMany({
    where: {
      status: { in: ["ACTIVE", "WAITING"] }, nextRunAt: { lte: now }, journey: { status: "ACTIVE" },
      ...(options.onlyOrganizationId ? { organizationId: options.onlyOrganizationId } : {}),
      OR: [{ claimedAt: null }, { claimedAt: { lt: staleClaim } }],
    },
    orderBy: { nextRunAt: "asc" }, take: Math.min(Math.max(max, 1), 200), select: { id: true },
  })
  let processed = 0, failed = 0
  for (const { id } of due) {
    // Atomic claim: only one worker wins a given enrollment.
    const claimed = await prisma.journeyEnrollment.updateMany({
      where: { id, status: { in: ["ACTIVE", "WAITING"] }, nextRunAt: { lte: now }, OR: [{ claimedAt: null }, { claimedAt: { lt: staleClaim } }] },
      data: { claimedAt: new Date(), attempts: { increment: 1 } },
    })
    if (!claimed.count) continue
    try {
      await processEnrollment(id)
      // A follow-up plan that ran to its end without a purchase hands the lead on to a nurture plan.
      await startNurtureAfter(id)
      processed++
    } catch (error) {
      failed++
      const message = error instanceof Error ? error.message : "Unexpected error"
      const current = await prisma.journeyEnrollment.findUnique({ where: { id }, select: { attempts: true } })
      const exhausted = (current?.attempts ?? 0) >= MAX_ATTEMPTS
      await prisma.journeyEnrollment.update({ where: { id }, data: exhausted
        ? { status: "FAILED", lastError: message.slice(0, 500), nextRunAt: null, claimedAt: null }
        : { lastError: message.slice(0, 500), nextRunAt: new Date(Date.now() + 5 * 60_000), claimedAt: null } }).catch(() => undefined)
    }
  }
  return { due: due.length, processed, failed }
}
