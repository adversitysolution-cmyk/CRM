import { z } from "zod"
import { addDays, zonedDayStartUtc } from "@/lib/timezone"

/** A phone number reduced to its last ten digits, so "+91 98765 43210" and "98765-43210" are the same person. Null when it has too few digits to match on. */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "")
  if (digits.length < 7) return null
  return digits.slice(-10)
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/**
 * What the discount takes off a sale. A percentage is worked out on the whole sale; a fixed amount is capped at the sale total,
 * so a sale can never go below zero.
 */
export function discountFor(total: number, campaign: { discountType: "PERCENT" | "AMOUNT"; discountValue: number }): { discount: number; newTotal: number } {
  const raw = campaign.discountType === "PERCENT" ? (total * campaign.discountValue) / 100 : campaign.discountValue
  const discount = roundMoney(Math.min(Math.max(raw, 0), total))
  return { discount, newTotal: roundMoney(total - discount) }
}

export function describeDiscount(campaign: { discountType: "PERCENT" | "AMOUNT"; discountValue: number }): string {
  return campaign.discountType === "PERCENT" ? `${campaign.discountValue}% off` : `₹${campaign.discountValue} off`
}

/**
 * The range a campaign draws from. A campaign with no range set uses its single value for both ends, so older campaigns keep working.
 */
export function campaignRange(campaign: { discountValue: number; discountMin?: number | null; discountMax?: number | null }): { min: number; max: number } {
  const min = campaign.discountMin ?? campaign.discountValue
  const max = campaign.discountMax ?? campaign.discountValue
  return { min: Math.min(min, max), max: Math.max(min, max) }
}

/**
 * A random discount within the range. Percentages are whole numbers. Rupee amounts are whole rupees too, so a card never shows
 * paise the counter cannot explain. `random` returns a number from 0 up to, but not including, 1.
 */
export function drawPrize(range: { min: number; max: number }, random: () => number = Math.random): number {
  const low = Math.ceil(range.min)
  const high = Math.floor(range.max)
  if (high <= low) return roundMoney(range.min)
  return low + Math.floor(random() * (high - low + 1))
}

export type CardCheckState = "valid" | "used" | "void" | "paused" | "expired" | "not_started"

/**
 * Whether a card can be used for a sale right now, in words the counter can act on. A used or cancelled card is never valid,
 * whatever the dates say. A campaign that is paused or archived stops its cards too.
 */
export function checkScratchCard(input: {
  card: { status: "ISSUED" | "REDEEMED" | "VOID"; redeemedAt: Date | null }
  campaign: { status: "ACTIVE" | "PAUSED" | "ARCHIVED"; startsAt: Date | null; endsAt: Date | null }
  now: Date
  formatDay: (date: Date) => string
}): { state: CardCheckState; title: string; detail: string } {
  const { card, campaign, now, formatDay } = input
  if (card.status === "VOID") return { state: "void", title: "Cancelled", detail: "This card was cancelled and cannot be used." }
  if (card.status === "REDEEMED") return { state: "used", title: "Already used", detail: card.redeemedAt ? `This card was used on ${formatDay(card.redeemedAt)}.` : "This card has already been used." }
  if (campaign.status !== "ACTIVE") return { state: "paused", title: "Not available", detail: campaign.status === "PAUSED" ? "This offer is paused right now." : "This offer has ended." }
  if (campaign.endsAt && now > campaign.endsAt) return { state: "expired", title: "Expired", detail: `This offer ended on ${formatDay(campaign.endsAt)}.` }
  if (campaign.startsAt && now < campaign.startsAt) return { state: "not_started", title: "Not started yet", detail: `This offer starts on ${formatDay(campaign.startsAt)}.` }
  return { state: "valid", title: "Valid", detail: "This card can be used now." }
}

const day = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date")]).default("")

const amountText = z.union([z.string(), z.number()]).transform((value) => String(value).trim())
const rupees = (text: string) => /^\d+(\.\d{1,2})?$/.test(text) && Number(text) > 0

export const scratchTierInputSchema = z.object({
  budgetMin: amountText,
  budgetMax: amountText,
  discountMin: amountText,
  discountMax: amountText,
})
export type ScratchTierInput = z.input<typeof scratchTierInputSchema>

export type TierBand = { budgetMin: number; budgetMax: number; discountMin: number; discountMax: number }

/**
 * The tier a customer's budget falls in. Bands are inclusive at both ends. Returns null when no band covers the budget, which means
 * no card can be given for that budget.
 */
export function tierFor<T extends TierBand>(tiers: T[], budget: number): T | null {
  if (!Number.isFinite(budget) || budget <= 0) return null
  return tiers.find((tier) => budget >= tier.budgetMin && budget <= tier.budgetMax) ?? null
}

/** Checks a list of budget tiers: each band and each discount is valid, and the bands do not overlap. */
export function tierProblems(tiers: { budgetMin: string; budgetMax: string; discountMin: string; discountMax: string }[]): string | null {
  const bands: { low: number; high: number }[] = []
  for (const [index, tier] of tiers.entries()) {
    const label = `Tier ${index + 1}`
    if (!rupees(tier.budgetMin) || !rupees(tier.budgetMax)) return `${label}: enter the budget range as numbers above zero`
    if (!rupees(tier.discountMin) || !rupees(tier.discountMax)) return `${label}: enter the discount range as numbers above zero`
    if (Number(tier.budgetMin) > Number(tier.budgetMax)) return `${label}: the largest budget is smaller than the smallest`
    if (Number(tier.discountMin) > Number(tier.discountMax)) return `${label}: the largest discount is smaller than the smallest`
    bands.push({ low: Number(tier.budgetMin), high: Number(tier.budgetMax) })
  }
  const sorted = [...bands].sort((a, b) => a.low - b.low)
  for (let i = 1; i < sorted.length; i++) if (sorted[i].low <= sorted[i - 1].high) return "Two budget ranges overlap. Make each budget range start after the one before it ends"
  return null
}

export const scratchCampaignInputSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(1, "Give the campaign a name").max(80, "Keep the name under 80 characters"),
    headline: z.string().trim().min(1, "Write the headline on the card").max(60, "Keep the headline under 60 characters"),
    prize: z.string().trim().min(1, "Say what the customer wins").max(160, "Keep it under 160 characters"),
    terms: z.string().trim().max(2000, "Keep the terms under 2000 characters").default(""),
    discountType: z.enum(["PERCENT", "AMOUNT"]),
    discountMin: amountText,
    discountMax: amountText.default(""),
    theme: z.enum(["CLASSIC", "CHRISTMAS"]).default("CLASSIC"),
    /// Empty when the campaign is for one product only, or when a single range is used instead of budget tiers.
    productId: z.string().nullable().default(null),
    tiers: z.array(scratchTierInputSchema).max(12).default([]),
    startsOn: day,
    endsOn: day,
    status: z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]).default("ACTIVE"),
  })
  .superRefine((value, ctx) => {
    const low = Number(value.discountMin)
    const high = Number(value.discountMax)
    const valid = (text: string) => /^\d+(\.\d{1,2})?$/.test(text) && Number(text) > 0
    if (value.tiers.length > 0) {
      const problem = tierProblems(value.tiers)
      if (problem) ctx.addIssue({ code: "custom", path: ["tiers"], message: problem })
      if (value.discountType !== "AMOUNT") ctx.addIssue({ code: "custom", path: ["discountType"], message: "Budget tiers give rupee amounts. Choose fixed amount off" })
      if (value.endsOn && value.startsOn && value.endsOn < value.startsOn) ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The end date is before the start date" })
      return
    }
    if (!valid(value.discountMin)) ctx.addIssue({ code: "custom", path: ["discountMin"], message: "Enter the smallest discount as a number above zero" })
    if (!valid(value.discountMax)) ctx.addIssue({ code: "custom", path: ["discountMax"], message: "Enter the largest discount as a number above zero" })
    if (valid(value.discountMin) && valid(value.discountMax) && low > high) ctx.addIssue({ code: "custom", path: ["discountMax"], message: "The largest discount is smaller than the smallest" })
    if (value.discountType === "PERCENT" && valid(value.discountMax) && high > 100) ctx.addIssue({ code: "custom", path: ["discountMax"], message: "A percentage cannot be more than 100" })
    if (value.startsOn && value.endsOn && value.endsOn < value.startsOn) ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The end date is before the start date" })
  })
export type ScratchCampaignInput = z.input<typeof scratchCampaignInputSchema>

/** Turns the dates typed in the form into exact moments in the company's time zone: the start of the first day and the end of the last. */
export function scratchWindow(startsOn: string, endsOn: string, timeZone: string) {
  return {
    startsAt: startsOn ? zonedDayStartUtc(startsOn, timeZone) : null,
    endsAt: endsOn ? new Date(zonedDayStartUtc(addDays(endsOn, 1), timeZone).getTime() - 1) : null,
  }
}
