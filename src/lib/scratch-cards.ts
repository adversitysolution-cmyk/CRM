import "server-only"
import { randomInt } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { generateOfferCode, normalizeOfferCode } from "@/lib/offer"
import { campaignRange, checkScratchCard, describeDiscount, discountFor, drawPrize, phoneKey, tierFor } from "@/lib/scratch-card"
import { formatDayShort } from "@/lib/timezone"

/** A refusal the counter or the telecaller can read out. Thrown inside a transaction, so nothing is saved when it is thrown. */
export class ScratchCardError extends Error {}

type Issued = { id: string; code: string; prize: string; headline: string; alreadyHad: boolean; theme: string; discount: number }

/** Inserts one card for one phone number in one campaign. A repeat phone number gets the card it already has, never a second one. */
async function insertCard(input: {
  organizationId: string
  campaignId: string
  phoneKey: string
  leadId: string
  prizeValue: number
  tierId?: string | null
  budget?: number | null
  issuedById?: string | null
  describe: (value: number) => string
  headline: string
  theme: string
}): Promise<Issued> {
  const existing = await prisma.scratchCard.findUnique({ where: { campaignId_phoneKey: { campaignId: input.campaignId, phoneKey: input.phoneKey } }, select: { id: true, code: true, prizeValue: true } })
  if (existing) return { id: existing.id, code: existing.code, prize: input.describe(Number(existing.prizeValue ?? input.prizeValue)), headline: input.headline, alreadyHad: true, theme: input.theme, discount: Number(existing.prizeValue ?? input.prizeValue) }
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateOfferCode((max) => randomInt(max))
    try {
      const card = await prisma.scratchCard.create({
        data: {
          organizationId: input.organizationId,
          campaignId: input.campaignId,
          code,
          phoneKey: input.phoneKey,
          leadId: input.leadId,
          prizeValue: input.prizeValue,
          tierId: input.tierId ?? null,
          budget: input.budget ?? null,
          issuedById: input.issuedById ?? null,
        },
        select: { id: true, code: true },
      })
      return { id: card.id, code: card.code, prize: input.describe(input.prizeValue), headline: input.headline, alreadyHad: false, theme: input.theme, discount: input.prizeValue }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const target = String(error.meta?.target ?? "")
        // Two requests for the same phone number at the same moment: the second takes the card the first one made.
        if (target.includes("phoneKey")) {
          const raced = await prisma.scratchCard.findUnique({ where: { campaignId_phoneKey: { campaignId: input.campaignId, phoneKey: input.phoneKey } }, select: { id: true, code: true, prizeValue: true } })
          if (raced) return { id: raced.id, code: raced.code, prize: input.describe(Number(raced.prizeValue ?? input.prizeValue)), headline: input.headline, alreadyHad: true, theme: input.theme, discount: Number(raced.prizeValue ?? input.prizeValue) }
        }
        // A code clash is rare: try again with a new code.
        if (target.includes("code")) continue
      }
      throw error
    }
  }
  throw new ScratchCardError("Could not make a card. Please try again.")
}

type CampaignValues = { discountType: "PERCENT" | "AMOUNT"; discountValue: { toString(): string } | number; discountMin: { toString(): string } | number | null; discountMax: { toString(): string } | number | null; prize: string; headline: string; theme: string }
const num = (value: { toString(): string } | number | null | undefined) => (value === null || value === undefined ? null : Number(value.toString()))

function describer(campaign: CampaignValues) {
  return (value: number) => describeDiscount({ discountType: campaign.discountType, discountValue: value })
}

/**
 * Gives a card from the sign-up link. The customer's own phone number is used, and the campaign's range sets the discount.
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
}): Promise<Issued | null> {
  const key = phoneKey(phone)
  if (!key) return null
  const campaign = await prisma.scratchCardCampaign.findFirst({
    where: {
      organizationId,
      status: "ACTIVE",
      productId: null,
      tiers: { none: {} },
      ...(campaignId ? { id: campaignId } : {}),
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { createdAt: "desc" },
  })
  if (!campaign) return null
  const range = campaignRange({ discountValue: Number(campaign.discountValue), discountMin: num(campaign.discountMin), discountMax: num(campaign.discountMax) })
  const prizeValue = drawPrize(range)
  return insertCard({ organizationId, campaignId: campaign.id, phoneKey: key, leadId, prizeValue, describe: describer(campaign), headline: campaign.headline, theme: campaign.theme })
}

/**
 * Gives a card from the telecaller's screen. The budget the telecaller enters picks the tier, and the discount is random within it.
 * A product-only campaign is used only for a customer who asked about that product. Each phone number gets one card per campaign.
 */
export async function giveScratchCardForLead({
  organizationId,
  leadId,
  budget,
  issuedById,
  now = new Date(),
}: {
  organizationId: string
  leadId: string
  budget: number
  issuedById: string
  now?: Date
}): Promise<Issued> {
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId }, select: { phone: true } })
  if (!lead) throw new ScratchCardError("That customer was not found")
  const key = phoneKey(lead.phone)
  if (!key) throw new ScratchCardError("This customer has no usable mobile number, so a card cannot be tied to them.")
  if (!(budget > 0)) throw new ScratchCardError("Enter the customer's budget")

  const [interests, campaigns] = await Promise.all([
    prisma.leadInterest.findMany({ where: { organizationId, leadId }, select: { productId: true } }),
    prisma.scratchCardCampaign.findMany({
      where: {
        organizationId,
        status: "ACTIVE",
        tiers: { some: {} },
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      include: { tiers: { orderBy: { position: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
  ])
  const interested = new Set(interests.map((row) => row.productId))
  // Product campaigns come first, so a customer who asked about a laptop is offered that laptop's campaign before a general one.
  const ordered = [...campaigns.filter((campaign) => campaign.productId && interested.has(campaign.productId)), ...campaigns.filter((campaign) => !campaign.productId)]

  for (const campaign of ordered) {
    const tier = tierFor(
      campaign.tiers.map((row) => ({ id: row.id, budgetMin: Number(row.budgetMin), budgetMax: Number(row.budgetMax), discountMin: Number(row.discountMin), discountMax: Number(row.discountMax) })),
      budget,
    )
    if (!tier) continue
    const existing = await prisma.scratchCard.findUnique({ where: { campaignId_phoneKey: { campaignId: campaign.id, phoneKey: key } }, select: { id: true } })
    if (existing) {
      const card = await prisma.scratchCard.findUniqueOrThrow({ where: { id: existing.id }, select: { id: true, code: true, prizeValue: true } })
      return { id: card.id, code: card.code, prize: describer(campaign)(Number(card.prizeValue)), headline: campaign.headline, alreadyHad: true, theme: campaign.theme, discount: Number(card.prizeValue) }
    }
    const prizeValue = drawPrize({ min: tier.discountMin, max: tier.discountMax })
    return insertCard({
      organizationId,
      campaignId: campaign.id,
      phoneKey: key,
      leadId,
      prizeValue,
      tierId: tier.id,
      budget,
      issuedById,
      describe: describer(campaign),
      headline: campaign.headline,
      theme: campaign.theme,
    })
  }
  throw new ScratchCardError("No active offer fits this budget. Check the budget, or make an offer active for it.")
}

/** Accepts a typed code in any shape and returns the stored form, or null when it cannot be a scratch-card code. */
export function parseScratchCode(input: string): string | null {
  return normalizeOfferCode(input)
}

type CardWithCampaign = Prisma.ScratchCardGetPayload<{ include: { campaign: { include: { product: { select: { name: true } } } } } }>

/** The discount this card gives: its own drawn value, or the campaign's single value for cards issued before ranges. */
function cardValue(card: CardWithCampaign): number {
  return num(card.prizeValue) ?? Number(card.campaign.discountValue)
}

/**
 * Checks a card against a customer, a product and a sale total, the same way at the preview and at the final sale. A card for one
 * product works only on that product.
 */
async function assessScratchCard(
  db: Prisma.TransactionClient | typeof prisma,
  input: { organization: { id: string; timezone: string }; code: string; leadId: string; productId: string | null; saleTotal: number | null; now: Date },
): Promise<{ card: CardWithCampaign; discount: number; newTotal: number | null; campaignName: string }> {
  const card = await db.scratchCard.findFirst({ where: { organizationId: input.organization.id, code: input.code }, include: { campaign: { include: { product: { select: { name: true } } } } } })
  if (!card) throw new ScratchCardError("No card or coupon has this code.")
  const lead = await db.lead.findFirst({ where: { id: input.leadId, organizationId: input.organization.id }, select: { phone: true } })
  if (!lead) throw new ScratchCardError("That customer was not found")
  // A card belongs to one phone number. Whoever is being billed must be that person, otherwise the card is refused.
  if (phoneKey(lead.phone) !== card.phoneKey) throw new ScratchCardError("This card belongs to a different phone number. Scratch cards cannot be used by someone else.")
  if (card.campaign.productId && card.campaign.productId !== input.productId) throw new ScratchCardError(`This card only works on ${card.campaign.product?.name ?? "one product"}.`)
  const check = checkScratchCard({ card, campaign: card.campaign, now: input.now, formatDay: (date) => formatDayShort(date, input.organization.timezone) })
  if (check.state !== "valid") throw new ScratchCardError(`${check.title}. ${check.detail}`)
  if (input.saleTotal === null || input.saleTotal <= 0) throw new ScratchCardError("Enter the price first, so the discount can be worked out")
  const { discount, newTotal } = discountFor(input.saleTotal, { discountType: card.campaign.discountType, discountValue: cardValue(card) })
  return { card, discount, newTotal, campaignName: card.campaign.name }
}

/** For the sale form: what this code would take off, without using it. The real use happens inside the sale and checks again. */
export async function previewScratchCard(input: { organization: { id: string; timezone: string }; code: string; leadId: string; productId: string | null; saleTotal: number | null }) {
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
  input: { organization: { id: string; timezone: string }; code: string; leadId: string; productId: string; saleTotal: number | null; now?: Date },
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

