import { z } from "zod"
import { addDays, zonedDayStartUtc } from "@/lib/timezone"

/** No 0/O or 1/I/L, so a code read aloud or copied by hand is not mistaken. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const CODE_LENGTH = 8

export function generateOfferCode(random: (max: number) => number): string {
  const chars = Array.from({ length: CODE_LENGTH }, () => ALPHABET[random(ALPHABET.length)])
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`
}

/** Accepts what a person types: lower case, spaces, a missing hyphen. Returns the stored form, or null when it cannot be a code. */
export function normalizeOfferCode(input: string): string | null {
  const letters = input.toUpperCase().replace(/[^A-Z0-9]/g, "")
  if (letters.length !== CODE_LENGTH || [...letters].some((char) => !ALPHABET.includes(char))) return null
  return `${letters.slice(0, 4)}-${letters.slice(4)}`
}

/** A shared code is letters and numbers only, 3 to 20 of them, like LAUNCH25. Case, spaces and hyphens do not matter. */
export function normalizeSharedCode(input: string): string | null {
  const letters = input.toUpperCase().replace(/[^A-Z0-9]/g, "")
  return letters.length >= 3 && letters.length <= 20 ? letters : null
}

/** A starting suggestion from the offer's name, e.g. "Store opening" becomes STORE25. The person can change it. */
export function suggestSharedCode(name: string, random: () => number = Math.random): string {
  const word = (name.toUpperCase().match(/[A-Z0-9]+/)?.[0] ?? "OFFER").slice(0, 10)
  return `${word}${10 + Math.floor(random() * 90)}`
}

export type CodeCheckState = "valid" | "used" | "expired" | "not_started" | "paused" | "void" | "limit_reached"

/**
 * The answer to "can this code be used right now?", in words a person at the counter can act on. Checked in order of what
 * matters most: a used or cancelled code is never valid, whatever the dates say.
 */
export function checkOfferCode(input: {
  code: { status: "ISSUED" | "REDEEMED" | "VOID"; redeemedAt: Date | null }
  offer: { status: "ACTIVE" | "PAUSED" | "ARCHIVED"; startsAt: Date | null; endsAt: Date | null; maxRedemptions: number | null }
  redeemedCount: number
  now: Date
  formatDay: (date: Date) => string
}): { state: CodeCheckState; title: string; detail: string } {
  const { code, offer, now, formatDay } = input
  if (code.status === "VOID") return { state: "void", title: "Cancelled", detail: "This code was cancelled and cannot be used." }
  if (code.status === "REDEEMED") return { state: "used", title: "Already used", detail: code.redeemedAt ? `This code was used on ${formatDay(code.redeemedAt)}.` : "This code has already been used." }
  if (offer.status !== "ACTIVE") return { state: "paused", title: "Offer not available", detail: offer.status === "PAUSED" ? "This offer is paused right now." : "This offer has ended." }
  if (offer.endsAt && now > offer.endsAt) return { state: "expired", title: "Expired", detail: `This offer ended on ${formatDay(offer.endsAt)}.` }
  if (offer.startsAt && now < offer.startsAt) return { state: "not_started", title: "Not started yet", detail: `This offer starts on ${formatDay(offer.startsAt)}.` }
  if (offer.maxRedemptions !== null && input.redeemedCount >= offer.maxRedemptions) return { state: "limit_reached", title: "Offer fully used", detail: "The limit for this offer has been reached." }
  return { state: "valid", title: "Valid", detail: "This code can be used now." }
}

const day = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date")]).default("")

export const offerInputSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(1, "Give the offer a name").max(80, "Keep the name under 80 characters"),
    benefit: z.string().trim().min(1, "Say what the customer gets").max(200, "Keep it under 200 characters"),
    terms: z.string().trim().max(2000, "Keep the terms under 2000 characters").default(""),
    startsOn: day,
    endsOn: day,
    maxRedemptions: z.union([z.string(), z.number()]).default(""),
    productIds: z.array(z.string()).max(50).default([]),
    status: z.enum(["ACTIVE", "PAUSED"]).default("ACTIVE"),
    codeType: z.enum(["PERSONAL", "SHARED"]).default("PERSONAL"),
    sharedCode: z.string().default(""),
    oncePerCustomer: z.boolean().default(true),
  })
  .superRefine((value, ctx) => {
    if (value.codeType === "SHARED" && !normalizeSharedCode(value.sharedCode)) ctx.addIssue({ code: "custom", path: ["sharedCode"], message: "Choose a code of 3 to 20 letters or numbers, like LAUNCH25" })
    if (value.startsOn && value.endsOn && value.endsOn < value.startsOn) ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The end date is before the start date" })
  })
export type OfferInput = z.input<typeof offerInputSchema>

export function parseMaxRedemptions(value: string | number): number | null | undefined {
  const text = String(value).trim()
  if (text === "") return null
  if (!/^\d+$/.test(text)) return undefined
  const number = Number(text)
  return number >= 1 && number <= 1_000_000 ? number : undefined
}

/** Turns the dates typed in the form into exact moments in the company's time zone: the start of the first day and the end of the last. */
export function offerWindow(startsOn: string, endsOn: string, timeZone: string) {
  return {
    startsAt: startsOn ? zonedDayStartUtc(startsOn, timeZone) : null,
    endsAt: endsOn ? new Date(zonedDayStartUtc(addDays(endsOn, 1), timeZone).getTime() - 1) : null,
  }
}
