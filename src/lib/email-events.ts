import "server-only"
import { timingSafeEqual } from "node:crypto"
import { z } from "zod"
import { prisma } from "@/lib/db"

export const emailEventSchema = z.object({
  type: z.enum(["bounce", "complaint"]),
  /** The Message-ID the sending provider reports (with or without angle brackets). */
  messageId: z.string().trim().min(3).max(300),
  reason: z.string().max(500).optional(),
})
export const emailEventsBodySchema = z.union([emailEventSchema.transform((event) => [event]), z.object({ events: z.array(emailEventSchema).min(1).max(100) }).transform((body) => body.events)])

export function bearerMatches(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header?.startsWith("Bearer ")) return false
  const given = Buffer.from(header.slice(7)), expected = Buffer.from(secret)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

const variants = (id: string) => {
  const bare = id.replace(/^<|>$/g, "")
  return [...new Set([id, bare, `<${bare}>`])]
}

/**
 * A bounce or spam complaint means this address must never be emailed again.
 * Providers identify messages by their Message-ID, which we store when sending,
 * so we can only ever touch messages this system sent — and always inside the
 * workspace that sent them.
 */
export async function applyEmailEvent(event: z.infer<typeof emailEventSchema>): Promise<boolean> {
  const ids = variants(event.messageId)
  const reason = event.type === "bounce" ? "BOUNCED" : "COMPLAINED"
  const eventType = event.type === "bounce" ? ("BOUNCED" as const) : ("COMPLAINED" as const)
  const now = new Date()
  const journeyMessage = await prisma.journeyMessage.findFirst({ where: { providerId: { in: ids } }, select: { id: true, organizationId: true, toAddress: true, enrollmentId: true } })
  if (journeyMessage) {
    const emailNormalized = journeyMessage.toAddress.trim().toLowerCase()
    await prisma.$transaction([
      prisma.campaignSuppression.upsert({ where: { organizationId_emailNormalized: { organizationId: journeyMessage.organizationId, emailNormalized } }, create: { organizationId: journeyMessage.organizationId, emailNormalized, reason }, update: {} }),
      prisma.journeyMessageEvent.upsert({ where: { providerEventId: `${event.type}:${journeyMessage.id}` }, create: { messageId: journeyMessage.id, type: eventType, occurredAt: now, providerEventId: `${event.type}:${journeyMessage.id}` }, update: {} }),
      prisma.journeyEnrollment.updateMany({ where: { id: journeyMessage.enrollmentId, status: { in: ["ACTIVE", "WAITING"] } }, data: { status: "EXITED", exitReason: event.type === "bounce" ? "bounced" : "complained", completedAt: now, nextRunAt: null, waitingMessageId: null } }),
    ])
    return true
  }
  // Back-in-stock alert emails: a bounce or complaint blocks the address for every kind of email from that workspace.
  const alertRecipient = await prisma.stockAlertRecipient.findFirst({ where: { providerId: { in: ids } }, select: { id: true, organizationId: true, emailNormalized: true } })
  if (alertRecipient) {
    await prisma.$transaction([
      prisma.campaignSuppression.upsert({ where: { organizationId_emailNormalized: { organizationId: alertRecipient.organizationId, emailNormalized: alertRecipient.emailNormalized } }, create: { organizationId: alertRecipient.organizationId, emailNormalized: alertRecipient.emailNormalized, reason }, update: {} }),
      prisma.stockAlertRecipient.update({ where: { id: alertRecipient.id }, data: { error: event.reason?.slice(0, 500) ?? (event.type === "bounce" ? "Bounced" : "Complaint") } }),
    ])
    return true
  }
  const offerCode = await prisma.offerCode.findFirst({ where: { emailProviderId: { in: ids } }, select: { organizationId: true, emailNormalized: true } })
  if (offerCode?.emailNormalized) {
    await prisma.campaignSuppression.upsert({ where: { organizationId_emailNormalized: { organizationId: offerCode.organizationId, emailNormalized: offerCode.emailNormalized } }, create: { organizationId: offerCode.organizationId, emailNormalized: offerCode.emailNormalized, reason }, update: {} })
    return true
  }
  const recipient = await prisma.campaignRecipient.findFirst({ where: { providerId: { in: ids } }, select: { id: true, emailNormalized: true, campaign: { select: { organizationId: true } } } })
  if (!recipient) return false
  await prisma.$transaction([
    prisma.campaignSuppression.upsert({ where: { organizationId_emailNormalized: { organizationId: recipient.campaign.organizationId, emailNormalized: recipient.emailNormalized } }, create: { organizationId: recipient.campaign.organizationId, emailNormalized: recipient.emailNormalized, reason }, update: {} }),
    prisma.campaignEvent.upsert({ where: { providerEventId: `${event.type}:${recipient.id}` }, create: { recipientId: recipient.id, type: eventType, occurredAt: now, providerEventId: `${event.type}:${recipient.id}` }, update: {} }),
    ...(event.type === "bounce" ? [prisma.campaignRecipient.update({ where: { id: recipient.id }, data: { status: "BOUNCED", lastError: event.reason?.slice(0, 500) ?? "Bounced" } })] : []),
  ])
  return true
}
