import "server-only"
import { randomInt } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { generateOfferCode, normalizeOfferCode } from "@/lib/offer"
import { campaignRange, checkScratchCard, describeDiscount, discountFor, drawPrize, phoneKey } from "@/lib/scratch-card"
import { formatDayShort } from "@/lib/timezone"

/**
 * Gives a newly registered customer their scratch card for the company's active campaign. One card per phone number per campaign:
 * if this phone number already has one, that same card comes back, so resubmitting the form never makes a second card.
 * Returns null when there is no active campaign or the registration has no usable phone number.
 */
export async function issueScratchCard({
  organizationId,
  leadId,
  phone,
  campaignId = null,
  now = new Date(),
}: {
  organizationId: string
  leadId: string
  phone: string | null | undefined
  /** The campaign the customer signed up through. Empty means the newest active campaign. */
  campaignId?: string | null
  now?: Date
}): Promise<{ id: string; code: string; prize: string; headline: string; alreadyHad: boolean; theme: string } | null> {
  const key = phoneKey(phone)
  if (!key) return null
  const campaign = await prisma.scratchCardCampaign.findFirst({
    where: {
      organizationId,
      status: "ACTIVE",
      ...(campaignId ? { id: campaignId } : {}),
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, prize: true, headline: true, discountType: true, discountValue: true, discountMin: true, discountMax: true, theme: true },
  })
  if (!campaign) return null

  const existing = await prisma.scratchCard.findUnique({ where: { campaignId_phoneKey: { campaignId: campaign.id, phoneKey: key } }, select: { id: true, code: true, prizeValue: true } })
  if (existing) return { id: existing.id, code: existing.code, prize: describeCardPrize(campaign, existing.prizeValue), headline: campaign.headline, alreadyHad: true, theme: campaign.theme }
  // Each new card gets its own random discount within the campaign's range. A repeat registration keeps the discount it already has.
  const prizeValue = drawPrize(campaignRange(campaignValues(campaign)))

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateOfferCode((max) => randomInt(max))
    try {
      const card = await prisma.scratchCard.create({
        data: { organizationId, campaignId: campaign.id, code, phoneKey: key, leadId, prizeValue },
        select: { id: true, code: true },
      })
      return { id: card.id, code: card.code, prize: describeCardPrize(campaign, prizeValue), headline: campaign.headline, alreadyHad: false, theme: campaign.theme }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const target = String(error.meta?.target ?? "")
        // Two submissions from the same phone number at the same moment: the second one takes the card the first one made.
        if (target.includes("phoneKey")) {
          const raced = await prisma.scratchCard.findUnique({ where: { campaignId_phoneKey: { campaignId: campaign.id, phoneKey: key } }, select: { id: true, code: true } })
          if (raced) return { id: raced.id, code: raced.code, prize: describeCardPrize(campaign, null), headline: campaign.headline, alreadyHad: true, theme: campaign.theme }
        }
        // A code clash is rare: try again with a new code.
        if (target.includes("code")) continue
      }
      throw error
    }
  }
  return null
}

type CampaignValues = { discountType: "PERCENT" | "AMOUNT"; discountValue: { toString(): string } | number; discountMin: { toString(): string } | number | null; discountMax: { toString(): string } | number | null }

const num = (value: { toString(): string } | number | null | undefined) => (value === null || value === undefined ? null : Number(value.toString()))

function campaignValues(campaign: CampaignValues) {
  return { discountType: campaign.discountType, discountValue: Number(campaign.discountValue), discountMin: num(campaign.discountMin), discountMax: num(campaign.discountMax) }
}

/** What a card says it is worth. Uses the card's own drawn value, or the campaign's single value for older cards. */
function describeCardPrize(campaign: CampaignValues, prizeValue: { toString(): string } | number | null) {
  const value = num(prizeValue) ?? Number(campaign.discountValue)
  return `${describeDiscount({ discountType: campaign.discountType, discountValue: value })}`
}

/** Accepts a typed code in any shape and returns the stored form, or null when it cannot be a scratch-card code. */
export function parseScratchCode(input: string): string | null {
  return normalizeOfferCode(input)
}

/** A refusal the counter can read out. Thrown inside the sale's transaction, so nothing is saved when it is thrown. */
export class ScratchCardError extends Error {}

type CardWithCampaign = Prisma.ScratchCardGetPayload<{ include: { campaign: true } }>

/** The discount this card gives: its own drawn value, or the campaign's single value for cards issued before ranges. */
function cardValue(card: CardWithCampaign): number {
  return num(card.prizeValue) ?? Number(card.campaign.discountValue)
}

/** Checks a card against a customer and a sale total, the same way at the preview and at the final sale. */
async function assessScratchCard(
  db: Prisma.TransactionClient | typeof prisma,
  input: { organization: { id: string; timezone: string }; code: string; leadId: string; saleTotal: number | null; now: Date },
): Promise<{ card: CardWithCampaign; discount: number; newTotal: number | null; campaignName: string }> {
  const card = await db.scratchCard.findFirst({ where: { organizationId: input.organization.id, code: input.code }, include: { campaign: true } })
  if (!card) throw new ScratchCardError("No card or coupon has this code.")
  const lead = await db.lead.findFirst({ where: { id: input.leadId, organizationId: input.organization.id }, select: { phone: true } })
  if (!lead) throw new ScratchCardError("That customer was not found")
  // A card belongs to one phone number. Whoever is being billed must be that person, otherwise the card is refused.
  if (phoneKey(lead.phone) !== card.phoneKey) throw new ScratchCardError("This card belongs to a different phone number. Scratch cards cannot be used by someone else.")
  const check = checkScratchCard({
    card,
    campaign: card.campaign,
    now: input.now,
    formatDay: (date) => formatDayShort(date, input.organization.timezone),
  })
  if (check.state !== "valid") throw new ScratchCardError(`${check.title}. ${check.detail}`)
  if (input.saleTotal === null || input.saleTotal <= 0) throw new ScratchCardError("Enter the price first, so the discount can be worked out")
  const { discount, newTotal } = discountFor(input.saleTotal, { discountType: card.campaign.discountType, discountValue: cardValue(card) })
  return { card, discount, newTotal, campaignName: card.campaign.name }
}

/** For the sale form: what this code would take off, without using it. The real use happens inside the sale and checks again. */
export async function previewScratchCard(input: { organization: { id: string; timezone: string }; code: string; leadId: string; saleTotal: number | null }) {
  try {
    const { card, discount, newTotal, campaignName } = await assessScratchCard(prisma, { ...input, now: new Date() })
    return { ok: true as const, code: card.code, campaignName, discountType: card.campaign.discountType, discountValue: cardValue(card), discount, newTotal, prize: card.campaign.prize }
  } catch (error) {
    if (error instanceof ScratchCardError) return { ok: false as const, message: error.message }
    throw error
  }
}

/**
 * Uses a card on a sale, inside the sale's transaction. Returns the discount to take off the sale. The card row is locked, so two
 * counters cannot both use the same card. Call markScratchCardUsed once the sale row exists.
 */
export async function redeemScratchCardInTx(
  tx: Prisma.TransactionClient,
  input: { organization: { id: string; timezone: string }; code: string; leadId: string; saleTotal: number | null; now?: Date },
): Promise<{ cardId: string; discount: number; newTotal: number | null; campaignName: string }> {
  const { card, discount, newTotal, campaignName } = await assessScratchCard(tx, { ...input, now: input.now ?? new Date() })
  await tx.$queryRaw`SELECT "id" FROM "ScratchCard" WHERE "id" = ${card.id} FOR UPDATE`
  const fresh = await tx.scratchCard.findUniqueOrThrow({ where: { id: card.id }, select: { status: true } })
  if (fresh.status !== "ISSUED") throw new ScratchCardError("This card has already been used.")
  return { cardId: card.id, discount, newTotal, campaignName }
}

/** Marks a card used by a sale. Runs in the same transaction as the sale. */
export async function markScratchCardUsed(tx: Prisma.TransactionClient, input: { cardId: string; saleId: string; userId: string; discount: number }) {
  const done = await tx.scratchCard.updateMany({
    where: { id: input.cardId, status: "ISSUED" },
    data: { status: "REDEEMED", redeemedAt: new Date(), redeemedById: input.userId, saleId: input.saleId, discountAmount: input.discount },
  })
  if (done.count !== 1) throw new ScratchCardError("This card has already been used.")
}
