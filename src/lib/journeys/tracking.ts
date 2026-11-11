import "server-only"
import { prisma } from "@/lib/db"
import { isEngagementClick } from "@/lib/journeys/engagement"
import { emailClickMode, parseStoredGraph } from "@/lib/journeys/graph"

type EventType = "OPENED" | "CLICKED"

/** Only messages that were really sent can have engagement recorded. */
export async function recordJourneyMessageEvent(messageId: string, type: EventType, url?: string) {
  const message = await prisma.journeyMessage.findFirst({ where: { id: messageId, status: "SENT" }, select: { id: true } })
  if (!message) return
  if (type === "OPENED") {
    await prisma.journeyMessageEvent.upsert({
      where: { providerEventId: `open:${messageId}` },
      create: { messageId, type, occurredAt: new Date(), providerEventId: `open:${messageId}` },
      update: {},
    })
  } else {
    const clickedAt = new Date()
    await prisma.journeyMessageEvent.create({ data: { messageId, type, occurredAt: clickedAt, url: url?.slice(0, 2048) } })
    await wakeOnEngagement(messageId, url ?? null, clickedAt)
  }
}

/**
 * A qualifying click ends a "Wait for click" immediately instead of waiting for
 * the deadline: the runner picks the lead up on its next tick and takes the
 * Clicked branch.
 */
async function wakeOnEngagement(messageId: string, clickedUrl: string | null, clickedAt: Date) {
  const message = await prisma.journeyMessage.findUnique({
    where: { id: messageId },
    select: { id: true, nodeId: true, sentAt: true, trackedUrl: true, enrollment: { select: { id: true, status: true, waitingMessageId: true, version: { select: { graph: true } } } } },
  })
  if (!message || message.enrollment.status !== "WAITING" || message.enrollment.waitingMessageId !== message.id) return
  const clickMode = emailClickMode(parseStoredGraph(message.enrollment.version.graph), message.nodeId)
  if (!isEngagementClick({ clickMode, trackedUrl: message.trackedUrl, clickedUrl, sentAt: message.sentAt, clickedAt })) return
  await prisma.journeyEnrollment.updateMany({
    where: { id: message.enrollment.id, status: "WAITING", waitingMessageId: message.id },
    data: { nextRunAt: new Date() },
  })
}

/**
 * Org-wide opt-out, same effect as a campaign unsubscribe, plus the lead
 * leaves any journey immediately so no further emails are queued for them.
 */
export async function unsubscribeJourneyMessage(messageId: string): Promise<boolean> {
  const message = await prisma.journeyMessage.findUnique({
    where: { id: messageId },
    select: { id: true, organizationId: true, toAddress: true, enrollmentId: true },
  })
  if (!message) return false
  const emailNormalized = message.toAddress.trim().toLowerCase()
  const now = new Date()
  await prisma.$transaction([
    prisma.campaignSuppression.upsert({
      where: { organizationId_emailNormalized: { organizationId: message.organizationId, emailNormalized } },
      create: { organizationId: message.organizationId, emailNormalized, reason: "UNSUBSCRIBED" },
      update: {},
    }),
    prisma.emailConsent.upsert({
      where: { organizationId_emailNormalized: { organizationId: message.organizationId, emailNormalized } },
      create: { organizationId: message.organizationId, emailNormalized, status: "UNSUBSCRIBED", confirmedAt: now },
      update: { status: "UNSUBSCRIBED", confirmedAt: now },
    }),
    prisma.journeyMessageEvent.upsert({
      where: { providerEventId: `unsubscribe:${messageId}` },
      create: { messageId, type: "UNSUBSCRIBED", occurredAt: now, providerEventId: `unsubscribe:${messageId}` },
      update: {},
    }),
    prisma.journeyEnrollment.updateMany({
      where: { id: message.enrollmentId, status: { in: ["ACTIVE", "WAITING"] } },
      data: { status: "EXITED", exitReason: "unsubscribed", completedAt: now, nextRunAt: null, waitingMessageId: null },
    }),
  ])
  return true
}
