import "server-only"
import { prisma } from "@/lib/db"
import { encrypt } from "@/lib/crypto"
import { hasFeature, limitOf, type Entitlements } from "@/lib/entitlements"
import { getPhoneNumber, inspectToken, listWabaPhoneNumbers, subscribeAppToWaba } from "@/lib/whatsapp/client"
import { refreshReadiness } from "@/lib/whatsapp/readiness-service"
import { checkFields, describeExpiry, missingScopes } from "@/lib/whatsapp/connect-rules"

export type ConnectedNumber = { id: string; displayPhone: string; verifiedName: string | null; qualityRating: string | null; messagingTier: string | null }
export type ConnectResult = { ok: true; account: ConnectedNumber; warnings: string[]; reconnected: boolean } | { ok: false; message: string; field?: "wabaId" | "phoneNumberId" | "token" | "appSecret" }

/**
 * Connects a number the owner already registered with Meta, from the three things Meta shows them (account id, phone number id, token)
 * plus the app secret when the number sits under their own Meta app. Everything is checked with Meta before anything is saved, so a typo
 * is caught here and not on the first customer message. The token and secret are stored encrypted and never shown again.
 */
export async function connectNumber(input: { organizationId: string; entitlements: Entitlements; fields: { wabaId: unknown; phoneNumberId: unknown; token: unknown; appSecret: unknown } }): Promise<ConnectResult> {
  const checked = checkFields(input.fields)
  if (!checked.ok) return { ok: false, message: checked.problem.message, field: checked.problem.field }
  const { wabaId, phoneNumberId, token, appSecret } = checked.value
  if (!hasFeature(input.entitlements, "WHATSAPP")) return { ok: false, message: "WhatsApp is not part of your plan." }

  const existing = await prisma.whatsAppAccount.findUnique({ where: { phoneNumberId } })
  if (existing && existing.organizationId !== input.organizationId) return { ok: false, message: "That number is already connected to another workspace.", field: "phoneNumberId" }
  if (existing && existing.status !== "DISCONNECTED") return { ok: false, message: "That number is already added. Use Update token if its token changed.", field: "phoneNumberId" }
  const limit = limitOf(input.entitlements, "waNumbers")
  if (limit !== null) {
    const used = await prisma.whatsAppAccount.count({ where: { organizationId: input.organizationId, status: { not: "DISCONNECTED" } } })
    if (used >= limit) return { ok: false, message: `Your plan allows ${limit} WhatsApp number${limit === 1 ? "" : "s"}, and that many are already connected.` }
  }

  const phone = await getPhoneNumber(token, phoneNumberId)
  if (!phone.ok) return { ok: false, message: `Meta did not accept these details: ${phone.info.message}`, field: phone.info.kind === "auth" ? "token" : "phoneNumberId" }
  if (phone.data.id && phone.data.id !== phoneNumberId) return { ok: false, message: "Meta returned a different phone number than the ID you gave.", field: "phoneNumberId" }

  const warnings: string[] = []
  const owned = await listWabaPhoneNumbers(token, wabaId)
  if (owned.ok) {
    if (!(owned.data.data ?? []).some((row) => row.id === phoneNumberId)) return { ok: false, message: "That phone number does not belong to that WhatsApp Business Account ID. Check both in WhatsApp Manager.", field: "wabaId" }
  } else if (owned.info.kind === "auth") {
    return { ok: false, message: `Meta would not let this token see that WhatsApp Business Account: ${owned.info.message}`, field: "token" }
  } else {
    warnings.push("Could not confirm the account ID with Meta. Check it if messages do not arrive.")
  }

  if (appSecret) {
    const inspected = await inspectToken(token, appSecret)
    if (inspected.ok) {
      const missing = missingScopes(inspected.scopes)
      if (missing.length) warnings.push(`The token is missing permission: ${missing.join(", ")}. Generate it again with both WhatsApp permissions ticked.`)
      const expiry = describeExpiry(inspected.expiresAt)
      if (expiry) warnings.push(expiry)
    } else if (inspected.reason === "secret_wrong") {
      return { ok: false, message: "The app secret does not match the app this token belongs to. Copy it again from Settings and Basic in your Meta app.", field: "appSecret" }
    } else if (inspected.reason === "token_invalid") {
      return { ok: false, message: "Meta says this token is no longer valid. Generate a new one.", field: "token" }
    } else {
      warnings.push("Could not double-check the app secret with Meta.")
    }
  } else {
    warnings.push("No app secret was given, so messages are verified against LeadHub's own Meta app only. If this number is under your own Meta app, add the secret or replies will not arrive.")
  }

  const subscribed = await subscribeAppToWaba(token, wabaId)
  if (!subscribed.ok) warnings.push(`Could not switch on message delivery for this account (${subscribed.info.message}). Replies may not arrive until it is on.`)
  if (phone.data.code_verification_status && phone.data.code_verification_status !== "VERIFIED") warnings.push("Meta shows this number as not yet verified. Finish its verification in WhatsApp Manager before sending.")

  const data = {
    organizationId: input.organizationId,
    wabaId,
    phoneNumberId,
    displayPhone: phone.data.display_phone_number ?? phoneNumberId,
    verifiedName: phone.data.verified_name ?? null,
    tokenEncrypted: encrypt(token),
    appSecretEncrypted: appSecret ? encrypt(appSecret) : null,
    isTest: false,
    status: "CONNECTED" as const,
    qualityRating: phone.data.quality_rating ?? null,
    messagingTier: phone.data.messaging_limit_tier ?? null,
  }
  const saved = existing
    ? await prisma.whatsAppAccount.update({ where: { id: existing.id }, data: { ...data, connectedAt: new Date() } })
    : await prisma.whatsAppAccount.create({ data })
  await refreshReadiness(saved.id).catch(() => undefined)
  const fresh = (await prisma.whatsAppAccount.findUnique({ where: { id: saved.id } })) ?? saved
  return { ok: true, account: { id: fresh.id, displayPhone: fresh.displayPhone, verifiedName: fresh.verifiedName, qualityRating: fresh.qualityRating, messagingTier: fresh.messagingTier }, warnings, reconnected: !!existing }
}

/** Replaces a number's token (and, if given, app secret) after checking the new token works for that same number. */
export async function updateCredentials(input: { organizationId: string; accountId: string; fields: { token: unknown; appSecret: unknown } }): Promise<{ ok: true; warnings: string[] } | { ok: false; message: string }> {
  const account = await prisma.whatsAppAccount.findFirst({ where: { id: input.accountId, organizationId: input.organizationId } })
  if (!account) return { ok: false, message: "Number not found" }
  if (account.isTest) return { ok: false, message: "The test number uses LeadHub's own connection." }
  const checked = checkFields({ wabaId: account.wabaId, phoneNumberId: account.phoneNumberId, token: input.fields.token, appSecret: input.fields.appSecret })
  if (!checked.ok) return { ok: false, message: checked.problem.message }
  const { token, appSecret } = checked.value
  const phone = await getPhoneNumber(token, account.phoneNumberId)
  if (!phone.ok) return { ok: false, message: `Meta did not accept this token for that number: ${phone.info.message}` }
  const warnings: string[] = []
  if (appSecret) {
    const inspected = await inspectToken(token, appSecret)
    if (inspected.ok) {
      const missing = missingScopes(inspected.scopes)
      if (missing.length) warnings.push(`The token is missing permission: ${missing.join(", ")}.`)
      const expiry = describeExpiry(inspected.expiresAt)
      if (expiry) warnings.push(expiry)
    } else if (inspected.reason === "secret_wrong") return { ok: false, message: "The app secret does not match this token's app." }
    else if (inspected.reason === "token_invalid") return { ok: false, message: "Meta says this token is not valid." }
  }
  await prisma.whatsAppAccount.update({ where: { id: account.id }, data: { tokenEncrypted: encrypt(token), ...(appSecret ? { appSecretEncrypted: encrypt(appSecret) } : {}), status: account.status === "ERROR" ? "CONNECTED" : account.status } })
  return { ok: true, warnings }
}
