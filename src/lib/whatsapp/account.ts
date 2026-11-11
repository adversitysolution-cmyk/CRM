import "server-only"
import type { WhatsAppAccount } from "@prisma/client"
import { prisma } from "@/lib/db"
import { decrypt } from "@/lib/crypto"
import { env } from "@/lib/env"

/** The access token to use for an account: its own encrypted one, or (for the platform test number only) the one in the environment. */
export function tokenFor(account: Pick<WhatsAppAccount, "tokenEncrypted" | "isTest">): string | null {
  if (account.tokenEncrypted) {
    try {
      return decrypt(account.tokenEncrypted)
    } catch {
      return null
    }
  }
  return account.isTest && env.WHATSAPP_ACCESS_TOKEN ? env.WHATSAPP_ACCESS_TOKEN : null
}

export type EnvCheck = { name: string; present: boolean }

/** Which WhatsApp settings the server has. Only whether each is set, never its value. */
export function checkEnvironment(): EnvCheck[] {
  return [
    ["WHATSAPP_APP_ID", env.WHATSAPP_APP_ID],
    ["WHATSAPP_APP_SECRET", env.WHATSAPP_APP_SECRET],
    ["WHATSAPP_ACCESS_TOKEN", env.WHATSAPP_ACCESS_TOKEN],
    ["WHATSAPP_PHONE_NUMBER_ID", env.WHATSAPP_PHONE_NUMBER_ID],
    ["WHATSAPP_BUSINESS_ACCOUNT_ID", env.WHATSAPP_BUSINESS_ACCOUNT_ID],
    ["WHATSAPP_WEBHOOK_VERIFY_TOKEN", env.WHATSAPP_WEBHOOK_VERIFY_TOKEN],
  ].map(([name, value]) => ({ name, present: value.length > 0 }))
}

/**
 * Attaches the platform test number (from the environment) to one workspace so its WhatsApp features can be tried
 * without a real number. A number belongs to one workspace at a time, so linking it elsewhere moves it.
 */
export async function linkTestNumber(organizationId: string): Promise<WhatsAppAccount | null> {
  if (!env.WHATSAPP_PHONE_NUMBER_ID || !env.WHATSAPP_BUSINESS_ACCOUNT_ID) return null
  return prisma.whatsAppAccount.upsert({
    where: { phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID },
    create: { organizationId, wabaId: env.WHATSAPP_BUSINESS_ACCOUNT_ID, phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID, displayPhone: "+1 555 676 6787", verifiedName: "Test Number", isTest: true, status: "CONNECTED" },
    update: { organizationId, isTest: true, status: "CONNECTED" },
  })
}
