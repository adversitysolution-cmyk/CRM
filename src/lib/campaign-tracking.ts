import "server-only"
import { prisma } from "@/lib/db"

export async function recordCampaignEvent(recipientId: string, type: "OPENED" | "CLICKED", url?: string) {
  const recipient = await prisma.campaignRecipient.findFirst({ where: {
    id: recipientId, status: { in: ["SENT", "DELIVERED"] }, campaign: { channel: "EMAIL" },
  }, select: { id: true } })
  if (!recipient) return
  if (type === "OPENED") {
    await prisma.campaignEvent.upsert({ where: { providerEventId: `open:${recipientId}` },
      create: { recipientId, type, occurredAt: new Date(), providerEventId: `open:${recipientId}` }, update: {} })
  } else {
    await prisma.campaignEvent.create({ data: { recipientId, type, occurredAt: new Date(), url: url?.slice(0, 2048) } })
  }
}
