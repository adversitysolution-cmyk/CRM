import "server-only"
import { randomInt } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { campaignPublicBase, campaignToken } from "@/lib/campaign-delivery"
import { sendMail } from "@/lib/mailer"
import { formatDayShort } from "@/lib/timezone"
import { checkOfferCode, generateOfferCode, normalizeOfferCode, normalizeSharedCode } from "@/lib/offer"
import { buildOfferEmail } from "@/lib/offer-email"
import { senderAddress } from "@/lib/stock-alerts"

export type IssueResult = { ok: true; id: string; code: string; alreadyHad: boolean } | { ok: false; message: string }

/**
 * Gives a person their own code for an offer. Each code is unique in the company and can be used once, so a code that is shared around
 * cannot be used twice. A person who was already given this offer for the same alert gets the same code back, not a second one.
 */
export async function issueOfferCode({
  organizationId,
  offerId,
  leadId,
  issuedById,
  source = "MANUAL",
  alertId = null,
}: {
  organizationId: string
  offerId: string
  leadId: string
  issuedById: string
  source?: "MANUAL" | "APOLOGY"
  alertId?: string | null
}): Promise<IssueResult> {
  const offer = await prisma.offer.findFirst({ where: { id: offerId, organizationId, status: "ACTIVE", codeType: "PERSONAL" }, select: { id: true } })
  if (!offer) return { ok: false, message: "That offer is not active, or it uses one shared code instead of personal codes" }
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId }, select: { id: true, email: true } })
  if (!lead) return { ok: false, message: "That customer was not found" }
  if (source === "APOLOGY" && alertId) {
    const existing = await prisma.offerCode.findFirst({ where: { alertId, leadId, source }, select: { id: true, code: true } })
    if (existing) return { ok: true, id: existing.id, code: existing.code, alreadyHad: true }
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateOfferCode((max) => randomInt(max))
    // A personal code must never be the same as one of the company's shared codes, or a lookup could not tell them apart.
    if (await prisma.offer.findFirst({ where: { organizationId, sharedCode: code.replace("-", "") }, select: { id: true } })) continue
    try {
      const row = await prisma.offerCode.create({
        data: { organizationId, offerId, code, leadId, email: lead.email, emailNormalized: lead.email?.trim().toLowerCase() ?? null, source, alertId, issuedById },
        select: { id: true },
      })
      return { ok: true, id: row.id, code, alreadyHad: false }
    } catch (error) {
      // Only a clash on the code itself is worth another try.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && String(error.meta?.target).includes("code")) continue
      throw error
    }
  }
  return { ok: false, message: "Could not make a code. Try again" }
}

export type EmailCodeResult = { ok: true } | { ok: false; message: string }

/** Emails a person their code. Refuses people who unsubscribed or whose address bounced, and tells the sender why. */
export async function emailOfferCode({
  organization,
  user,
  codeId,
  kind,
  productTitle,
  note,
}: {
  organization: { id: string; name: string; timezone: string }
  user: { id: string; email: string }
  codeId: string
  kind: "OFFER" | "APOLOGY"
  productTitle?: string
  note: string | null
}): Promise<EmailCodeResult> {
  const row = await prisma.offerCode.findFirst({
    where: { id: codeId, organizationId: organization.id },
    include: { offer: true, lead: { select: { name: true } } },
  })
  if (!row?.email || !row.emailNormalized) return { ok: false, message: "This customer has no email address" }
  const [suppressed, unsubscribed] = await Promise.all([
    prisma.campaignSuppression.findFirst({ where: { organizationId: organization.id, emailNormalized: row.emailNormalized }, select: { id: true } }),
    prisma.emailConsent.findFirst({ where: { organizationId: organization.id, emailNormalized: row.emailNormalized, status: "UNSUBSCRIBED" }, select: { id: true } }),
  ])
  if (suppressed || unsubscribed) return { ok: false, message: "This customer unsubscribed or their address is blocked" }
  if (row.offer.status !== "ACTIVE") return { ok: false, message: "That offer is not active" }

  const base = campaignPublicBase()
  const name = row.lead?.name ?? null
  const mail = buildOfferEmail({
    kind,
    organizationName: organization.name,
    recipientName: name,
    offerName: row.offer.name,
    benefit: row.offer.benefit,
    terms: row.offer.terms,
    code: row.code,
    validUntil: row.offer.endsAt ? formatDayShort(row.offer.endsAt, organization.timezone) : null,
    productTitle,
    note,
    claimUrl: `${base}/o/${row.id}?token=${campaignToken("offer-view", row.id)}`,
    unsubscribeUrl: `${base}/api/offers/unsubscribe/${row.id}?token=${campaignToken("offer-unsub", row.id)}`,
  })
  const fromAddress = senderAddress()
  const result = await sendMail({
    to: name ? { name: name.replace(/[\r\n"]/g, " "), address: row.email } : row.email,
    from: fromAddress ? { name: organization.name.replace(/[\r\n"]/g, " "), address: fromAddress } : undefined,
    replyTo: user.email,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    headers: { "List-Unsubscribe": `<${base}/api/offers/unsubscribe/${row.id}?token=${campaignToken("offer-unsub", row.id)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  })
  if (!result.ok) return { ok: false, message: result.reason === "not_configured" ? "Email is not set up on this server yet" : "The email could not be sent" }
  await prisma.offerCode.update({ where: { id: row.id }, data: { emailedAt: new Date(), emailProviderId: result.messageId ?? null } })
  return { ok: true }
}

/** Looks a typed code up and says whether it can be used right now. A shared code is tried first, then personal codes. */
export async function lookupOfferCode(organization: { id: string; timezone: string }, input: string) {
  const formatDay = (date: Date) => formatDayShort(date, organization.timezone)
  const shared = normalizeSharedCode(input)
  if (shared) {
    const offer = await prisma.offer.findFirst({ where: { organizationId: organization.id, sharedCode: shared, codeType: "SHARED" } })
    if (offer) {
      const usedCount = await prisma.offerRedemption.count({ where: { offerId: offer.id } })
      const check = checkOfferCode({ code: { status: "ISSUED", redeemedAt: null }, offer, redeemedCount: usedCount, now: new Date(), formatDay })
      return { found: true as const, kind: "shared" as const, offer, usedCount, check }
    }
  }
  const code = normalizeOfferCode(input)
  if (!code) return { found: false as const, message: "That does not look like a code. Personal codes have 8 letters and numbers, like K7QM-4TX9." }
  const row = await prisma.offerCode.findFirst({
    where: { organizationId: organization.id, code },
    include: { offer: true, lead: { select: { id: true, name: true, email: true, phone: true } } },
  })
  if (!row) return { found: false as const, message: "No offer has this code." }
  const redeemedCount = row.offer.maxRedemptions === null ? 0 : await prisma.offerCode.count({ where: { offerId: row.offerId, status: "REDEEMED" } })
  const check = checkOfferCode({ code: row, offer: row.offer, redeemedCount, now: new Date(), formatDay })
  return { found: true as const, kind: "personal" as const, row, check }
}

export type RedeemResult = { ok: true } | { ok: false; message: string }

/**
 * Marks a code as used. The offer is locked while this happens, so two people at two counters cannot both use the same code,
 * and the offer's overall limit cannot be passed by two codes used at the same moment.
 */
export async function redeemOfferCode({ organization, userId, codeId, note }: { organization: { id: string; timezone: string }; userId: string; codeId: string; note: string | null }): Promise<RedeemResult> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.offerCode.findFirst({ where: { id: codeId, organizationId: organization.id }, include: { offer: true } })
    if (!row) return { ok: false as const, message: "That code was not found" }
    await tx.$queryRaw`SELECT "id" FROM "Offer" WHERE "id" = ${row.offerId} FOR UPDATE`
    const fresh = await tx.offerCode.findUniqueOrThrow({ where: { id: row.id }, select: { status: true, redeemedAt: true } })
    const redeemedCount = row.offer.maxRedemptions === null ? 0 : await tx.offerCode.count({ where: { offerId: row.offerId, status: "REDEEMED" } })
    const check = checkOfferCode({ code: fresh, offer: row.offer, redeemedCount, now: new Date(), formatDay: (date) => formatDayShort(date, organization.timezone) })
    if (check.state !== "valid") return { ok: false as const, message: `${check.title}. ${check.detail}` }
    await tx.offerCode.update({ where: { id: row.id }, data: { status: "REDEEMED", redeemedAt: new Date(), redeemedById: userId, redeemNote: note } })
    return { ok: true as const }
  })
}

/**
 * Records one use of a shared code. The offer is locked while this happens so its overall limit cannot be passed, and when the customer
 * is known and the offer is once-per-customer, a second use by the same customer is refused. Without a customer there is nothing to
 * check against, which is the nature of a shared code.
 */
export async function redeemSharedOffer({ organization, userId, offerId, leadId, note }: { organization: { id: string; timezone: string }; userId: string; offerId: string; leadId: string | null; note: string | null }): Promise<RedeemResult & { usedCount?: number }> {
  return prisma.$transaction(async (tx) => {
    const offer = await tx.offer.findFirst({ where: { id: offerId, organizationId: organization.id, codeType: "SHARED" } })
    if (!offer) return { ok: false as const, message: "That offer was not found" }
    await tx.$queryRaw`SELECT "id" FROM "Offer" WHERE "id" = ${offer.id} FOR UPDATE`
    const usedCount = await tx.offerRedemption.count({ where: { offerId: offer.id } })
    const check = checkOfferCode({ code: { status: "ISSUED", redeemedAt: null }, offer, redeemedCount: usedCount, now: new Date(), formatDay: (date) => formatDayShort(date, organization.timezone) })
    if (check.state !== "valid") return { ok: false as const, message: `${check.title}. ${check.detail}` }
    if (leadId) {
      const lead = await tx.lead.findFirst({ where: { id: leadId, organizationId: organization.id }, select: { id: true } })
      if (!lead) return { ok: false as const, message: "That customer was not found" }
      if (offer.oncePerCustomer && (await tx.offerRedemption.count({ where: { offerId: offer.id, leadId } })) > 0) return { ok: false as const, message: "This customer has already used this offer" }
    }
    await tx.offerRedemption.create({ data: { organizationId: organization.id, offerId: offer.id, leadId, redeemedById: userId, note } })
    return { ok: true as const, usedCount: usedCount + 1 }
  })
}
