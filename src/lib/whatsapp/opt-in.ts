import "server-only"
import { prisma } from "@/lib/db"
import { checkPhone, countryForTimeZone } from "@/lib/phone"

/** Stores that this phone number agreed to be messaged on WhatsApp, and where they said so. Returns false when the number cannot be read. */
export async function recordWhatsAppOptIn({ organizationId, phone, timezone, source }: { organizationId: string; phone: string; timezone: string; source: string }): Promise<boolean> {
  const checked = checkPhone(phone, countryForTimeZone(timezone))
  if (!checked.ok) return false
  const now = new Date()
  await prisma.whatsAppContact.upsert({
    where: { organizationId_phone: { organizationId, phone: checked.e164 } },
    create: { organizationId, phone: checked.e164, optInAt: now, optInSource: source.slice(0, 80) },
    // Agreeing again clears an earlier "stop".
    update: { optInAt: now, optInSource: source.slice(0, 80), optOutAt: null },
  })
  return true
}
