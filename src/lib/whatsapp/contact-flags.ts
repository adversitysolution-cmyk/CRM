import "server-only"
import { prisma } from "@/lib/db"
import { notify } from "@/lib/notifications"

async function managers(organizationId: string) {
  return prisma.membership.findMany({ where: { organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
}

/**
 * Records that a number has no WhatsApp, so nobody keeps trying it, and tells the owners and admins so they can follow up another
 * way. The notice is one line per day that counts every number found that day, not one per number.
 */
export async function flagNotOnWhatsApp(organizationId: string, phone: string): Promise<void> {
  // The day is today by our clock, not the time Meta stamped on the event, so one day gives one notice however late an update arrives.
  const at = new Date()
  const existing = await prisma.whatsAppContact.findUnique({ where: { organizationId_phone: { organizationId, phone } }, select: { notOnWhatsAppAt: true } })
  await prisma.whatsAppContact.upsert({
    where: { organizationId_phone: { organizationId, phone } },
    create: { organizationId, phone, notOnWhatsAppAt: at },
    update: { notOnWhatsAppAt: at },
  })
  if (existing?.notOnWhatsAppAt) return
  const dayStart = new Date(at)
  dayStart.setUTCHours(0, 0, 0, 0)
  const today = await prisma.whatsAppContact.count({ where: { organizationId, notOnWhatsAppAt: { gte: dayStart } } })
  const day = dayStart.toISOString().slice(0, 10)
  await Promise.all(
    (await managers(organizationId)).map(({ userId }) =>
      notify({
        recipientId: userId,
        organizationId,
        type: "whatsapp_not_found",
        priority: "NORMAL",
        title: today === 1 ? "A number is not on WhatsApp" : `${today} numbers are not on WhatsApp`,
        body: "WhatsApp could not reach them. Those leads need an email or a call instead. They are skipped for WhatsApp from now on.",
        href: "/dashboard/whatsapp",
        dedupeKey: `wa-not-on:${organizationId}:${day}:${userId}`,
      }),
    ),
  )
}
