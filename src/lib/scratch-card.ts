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

export const scratchCampaignInputSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(1, "Give the campaign a name").max(80, "Keep the name under 80 characters"),
    headline: z.string().trim().min(1, "Write the headline on the card").max(60, "Keep the headline under 60 characters"),
    prize: z.string().trim().min(1, "Say what the customer wins").max(160, "Keep it under 160 characters"),
    terms: z.string().trim().max(2000, "Keep the terms under 2000 characters").default(""),
    discountType: z.enum(["PERCENT", "AMOUNT"]),
    discountValue: z.union([z.string(), z.number()]).transform((value) => String(value).trim()),
    startsOn: day,
    endsOn: day,
    status: z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]).default("ACTIVE"),
  })
  .superRefine((value, ctx) => {
    const number = Number(value.discountValue)
    if (!/^\d+(\.\d{1,2})?$/.test(value.discountValue) || !(number > 0)) {
      ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Enter the discount as a number above zero" })
    } else if (value.discountType === "PERCENT" && number > 100) {
      ctx.addIssue({ code: "custom", path: ["discountValue"], message: "A percentage cannot be more than 100" })
    }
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
