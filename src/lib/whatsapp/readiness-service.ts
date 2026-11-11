import "server-only"
import { prisma } from "@/lib/db"
import { tokenFor } from "@/lib/whatsapp/account"
import { getPhoneDetails, getWabaDetails, listSubscribedApps } from "@/lib/whatsapp/client"
import { assessNumber, type NumberFacts, type Readiness } from "@/lib/whatsapp/readiness"
import type { WhatsAppAccount } from "@prisma/client"

export function factsOf(account: Pick<WhatsAppAccount, "checkOk" | "checkedAt" | "phoneStatus" | "codeVerification" | "nameStatus" | "accountReview" | "businessVerification" | "subscribed" | "qualityRating" | "messagingTier">): NumberFacts {
  return { connectionOk: account.checkOk !== false, checkedAt: account.checkedAt, phoneStatus: account.phoneStatus, codeVerification: account.codeVerification, nameStatus: account.nameStatus, accountReview: account.accountReview, businessVerification: account.businessVerification, subscribed: account.subscribed, qualityRating: account.qualityRating, tier: account.messagingTier }
}

export const readinessOf = (account: Parameters<typeof factsOf>[0]): Readiness => assessNumber(factsOf(account))

/**
 * Asks Meta how a number stands and saves the answer: registration, display name, account review, business verification, whether messages
 * reach LeadHub, quality, and the real daily limit. The limit is read straight from Meta here, not from an update Meta is retiring.
 * One of the three questions failing never throws away what the others said.
 */
export async function refreshReadiness(accountId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const account = await prisma.whatsAppAccount.findUnique({ where: { id: accountId } })
  if (!account) return { ok: false, message: "Number not found" }
  const token = tokenFor(account)
  if (!token) {
    await prisma.whatsAppAccount.update({ where: { id: account.id }, data: { checkOk: false, checkedAt: new Date() } })
    return { ok: false, message: "This number has no stored connection. Add its token again." }
  }
  const [phone, waba, apps] = await Promise.all([getPhoneDetails(token, account.phoneNumberId), getWabaDetails(token, account.wabaId), listSubscribedApps(token, account.wabaId)])
  const data: Record<string, unknown> = { checkedAt: new Date() }
  if (phone.ok) {
    Object.assign(data, {
      checkOk: true,
      displayPhone: phone.data.display_phone_number ?? account.displayPhone,
      verifiedName: phone.data.verified_name ?? account.verifiedName,
      qualityRating: phone.data.quality_rating ?? account.qualityRating,
      messagingTier: phone.data.messaging_limit_tier ?? account.messagingTier,
      codeVerification: phone.data.code_verification_status ?? null,
      phoneStatus: phone.data.status ?? null,
      nameStatus: phone.data.name_status ?? null,
    })
    if (account.status === "ERROR") data.status = "CONNECTED"
  } else if (phone.info.kind === "auth") {
    Object.assign(data, { checkOk: false, status: "ERROR" })
  }
  if (waba.ok) Object.assign(data, { accountReview: waba.data.account_review_status ?? null, businessVerification: waba.data.business_verification_status ?? null })
  if (apps.ok) data.subscribed = (apps.data.data ?? []).length > 0
  await prisma.whatsAppAccount.update({ where: { id: account.id }, data })
  return phone.ok ? { ok: true } : { ok: false, message: phone.info.message }
}

/** Numbers not checked for six hours are checked again. Called from the scheduled ownership job. */
export async function refreshStaleNumbers(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 6 * 3_600_000)
  const due = await prisma.whatsAppAccount.findMany({ where: { isTest: false, status: { in: ["CONNECTED", "ERROR", "PAUSED"] }, OR: [{ checkedAt: null }, { checkedAt: { lt: cutoff } }] }, select: { id: true }, take: 25 })
  for (const { id } of due) await refreshReadiness(id).catch((error) => console.error(JSON.stringify({ event: "readiness_refresh_failed", error: error instanceof Error ? error.message : "unknown" })))
  return due.length
}
