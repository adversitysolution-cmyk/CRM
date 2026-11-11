import { z } from "zod"
import type { TemplateCategory } from "@/lib/whatsapp/templates"

/**
 * The rules of a WhatsApp campaign that need no database: who is left out and why, what it will cost, what the plan and
 * Meta's daily limit allow. Kept pure so the same answers show in the preview and decide the real send.
 */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
export const whatsappAudienceSchema = z
  .object({
    mode: z.enum(["ALL", "FILTERED"]),
    sourceIds: z.array(z.string().min(1)).max(50).default([]),
    /** Pipeline stages to include. Empty means any stage. */
    stageIds: z.array(z.string().min(1)).max(100).default([]),
    /** Also include leads that are not in any pipeline yet. Only meaningful together with stageIds. */
    includeNoPipeline: z.boolean().default(false),
    from: day,
    to: day,
    /** Send to at most this many people, newest leads first. */
    limit: z.number().int().min(1).max(10000).optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, { message: "The end date must follow the start date" })
export type WhatsAppAudience = z.infer<typeof whatsappAudienceSchema>
export const emptyWhatsAppAudience: WhatsAppAudience = { mode: "ALL", sourceIds: [], stageIds: [], includeNoPipeline: false }

export const MAX_CAMPAIGN_RECIPIENTS = 10_000
/** Nobody gets a second campaign message within this many days. */
export const REPEAT_DAYS = 7

export type ContactFlags = { blockedAt: Date | null; notOnWhatsAppAt: Date | null; optOutAt: Date | null; optInAt: Date | null; lastInboundAt: Date | null }

export type SkipReason = "BAD_NUMBER" | "DUPLICATE" | "BLOCKED" | "NOT_ON_WHATSAPP" | "OPTED_OUT" | "NO_PERMISSION" | "RECENTLY_MESSAGED" | "CANCELLED"

export const SKIP_LABEL: Record<SkipReason, string> = {
  BAD_NUMBER: "Phone number is not valid",
  DUPLICATE: "Same number already in the list",
  BLOCKED: "Blocked number",
  NOT_ON_WHATSAPP: "Not on WhatsApp",
  OPTED_OUT: "Asked not to be messaged",
  NO_PERMISSION: "Has not agreed to marketing messages",
  RECENTLY_MESSAGED: `Already got a campaign in the last ${REPEAT_DAYS} days`,
  CANCELLED: "Campaign was cancelled before it reached them",
}

/** Why one person must be left out, or null when they can be sent to. Marketing needs their permission; utility does not. */
export function whyLeftOut(category: TemplateCategory, contact: ContactFlags | null, recentlyMessaged: boolean): SkipReason | null {
  if (contact?.blockedAt) return "BLOCKED"
  if (contact?.optOutAt) return "OPTED_OUT"
  if (contact?.notOnWhatsAppAt) return "NOT_ON_WHATSAPP"
  if (category === "MARKETING" && !contact?.optInAt && !contact?.lastInboundAt) return "NO_PERMISSION"
  if (recentlyMessaged) return "RECENTLY_MESSAGED"
  return null
}

export type Counted = { total: number; willSend: number; leftOut: Partial<Record<SkipReason, number>> }

export function tally(reasons: (SkipReason | null)[]): Counted {
  const leftOut: Partial<Record<SkipReason, number>> = {}
  let willSend = 0
  for (const reason of reasons) {
    if (reason === null) willSend++
    else leftOut[reason] = (leftOut[reason] ?? 0) + 1
  }
  return { total: reasons.length, willSend, leftOut }
}

/** What Meta lets one number message in 24 hours, from the tier it reports. Until it reports one, the starting tier applies. */
export function tierCap(tier: string | null | undefined): number {
  switch ((tier ?? "").toUpperCase()) {
    case "TIER_50": return 50
    case "TIER_250": return 250
    case "TIER_1K": return 1_000
    case "TIER_2K": return 2_000
    case "TIER_10K": return 10_000
    case "TIER_100K": return 100_000
    case "TIER_UNLIMITED": return Number.MAX_SAFE_INTEGER
    default: return 250
  }
}

export type Rate = { price: number; currency: string }

/** An estimate, not a bill: Meta charges the real amount to the company's own Meta account. */
export function estimateCost(messages: number, rate: Rate | null): number | null {
  if (!rate) return null
  return Math.round(messages * rate.price * 100) / 100
}

export type LaunchCheck = { ok: boolean; problems: string[] }

/** Whether the plan lets this campaign start, with every reason written out for the person starting it. */
export function checkLaunch(input: {
  willSend: number
  category: TemplateCategory
  campaignsThisMonth: number
  marketingThisMonth: number
  limits: { campaignsPerMonth: number | null; marketingPerMonth: number | null }
}): LaunchCheck {
  const problems: string[] = []
  if (input.willSend === 0) problems.push("Nobody would receive this campaign. Change the audience or the template.")
  if (input.willSend > MAX_CAMPAIGN_RECIPIENTS) problems.push(`A campaign can reach at most ${MAX_CAMPAIGN_RECIPIENTS.toLocaleString("en-IN")} people. Use the "at most" box to cut it down.`)
  const { campaignsPerMonth, marketingPerMonth } = input.limits
  if (campaignsPerMonth !== null && input.campaignsThisMonth >= campaignsPerMonth) problems.push(`Your plan allows ${campaignsPerMonth} WhatsApp campaign${campaignsPerMonth === 1 ? "" : "s"} a month, and ${input.campaignsThisMonth} ${input.campaignsThisMonth === 1 ? "has" : "have"} already been started this month.`)
  if (input.category === "MARKETING" && marketingPerMonth !== null && input.marketingThisMonth + input.willSend > marketingPerMonth) {
    const left = Math.max(0, marketingPerMonth - input.marketingThisMonth)
    problems.push(`Your plan allows ${marketingPerMonth.toLocaleString("en-IN")} marketing messages a month and ${input.marketingThisMonth.toLocaleString("en-IN")} have gone out. You can send ${left.toLocaleString("en-IN")} more this month, and this campaign has ${input.willSend.toLocaleString("en-IN")}.`)
  }
  return { ok: problems.length === 0, problems }
}

/** The first moment of the current calendar month in a time zone, as a UTC date. */
export function monthStart(timeZone: string, now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now)
  const year = Number(parts.find((part) => part.type === "year")?.value)
  const month = Number(parts.find((part) => part.type === "month")?.value)
  // Find the UTC moment at which the zone's clock first reads the 1st of this month.
  const guess = Date.UTC(year, month - 1, 1)
  const offsetAt = (instant: number) => {
    const shown = new Date(new Intl.DateTimeFormat("sv-SE", { timeZone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(instant)).replace(" ", "T") + "Z")
    return shown.getTime() - instant
  }
  return new Date(guess - offsetAt(guess))
}

const TIER_ORDER = ["TIER_50", "TIER_250", "TIER_1K", "TIER_2K", "TIER_10K", "TIER_100K", "TIER_UNLIMITED"]

/**
 * Since October 2025 Meta counts the daily limit for the whole business portfolio, not for each number, so the highest tier any of the
 * company's numbers reports is the limit all of them share. Null when none has reported one (the starting tier then applies).
 */
export function portfolioTier(tiers: (string | null | undefined)[]): string | null {
  let best = -1
  for (const tier of tiers) best = Math.max(best, TIER_ORDER.indexOf((tier ?? "").toUpperCase()))
  return best < 0 ? null : TIER_ORDER[best]
}

/** How many days a campaign needs at the daily limit, counting what is left of today. 1 means it can finish today. */
export function daysNeeded(willSend: number, cap: number, roomNow: number): number {
  if (willSend <= roomNow) return 1
  if (!Number.isFinite(cap) || cap <= 0) return 1
  return 1 + Math.ceil((willSend - roomNow) / cap)
}

/** How many more people can be messaged today under Meta's limit, given who already was in the last 24 hours. */
export function roomToday(tier: string | null | undefined, messagedLast24h: number): number {
  return Math.max(0, tierCap(tier) - messagedLast24h)
}

export type CampaignView = "DRAFT" | "SCHEDULED" | "SENDING" | "PAUSED" | "COMPLETED" | "CANCELLED"
export const CAMPAIGN_STATUS_LABEL: Record<CampaignView, { label: string; style: string }> = {
  DRAFT: { label: "Draft", style: "border-neutral-200 bg-neutral-50 text-neutral-600" },
  SCHEDULED: { label: "Scheduled", style: "border-sky-200 bg-sky-50 text-sky-700" },
  SENDING: { label: "Sending", style: "border-amber-200 bg-amber-50 text-amber-800" },
  PAUSED: { label: "Paused", style: "border-orange-200 bg-orange-50 text-orange-800" },
  COMPLETED: { label: "Done", style: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  CANCELLED: { label: "Cancelled", style: "border-neutral-300 bg-neutral-100 text-neutral-600" },
}
