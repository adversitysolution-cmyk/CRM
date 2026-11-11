import { firstNameOf, type TemplateVariable } from "@/lib/whatsapp/templates"

/** Rules for the WhatsApp step and for putting a journey on hold. Pure code, so they can be tested without a database. */

export const JOURNEY_TOKENS = [
  { token: "{first_name}", description: "The lead's first name" },
  { token: "{name}", description: "The lead's full name" },
  { token: "{company}", description: "Your company name" },
  { token: "{product}", description: "What they bought most recently" },
  { token: "{price}", description: "What they paid for it" },
  { token: "{purchase_date}", description: "The day they bought it" },
  { token: "{warranty_until}", description: "The day the warranty ends" },
  { token: "{receipt_link}", description: "A link to their receipt and warranty card" },
  { token: "{review_link}", description: "Your review link, from Settings" },
] as const

/** What a customer bought, for the after-sales tokens. Anything we do not know is left out, never invented. */
export type PurchaseTokens = { product: string | null; version: string | null; price: string | null; date: string | null; warrantyUntil: string | null; receiptLink: string | null; reviewLink: string | null }

/** Tokens in a text that need a purchase or the review link, so setup can warn when one would be empty. */
export function purchaseTokensIn(text: string): string[] {
  return ["{product}", "{price}", "{purchase_date}", "{warranty_until}", "{receipt_link}", "{review_link}"].filter((token) => text.includes(token))
}

/** Fills the tokens a company can type into a template blank. A name we do not have becomes "there". */
export type TokenContext = { name: string | null; company: string; purchase?: PurchaseTokens }

export function fillTokens(text: string, context: TokenContext): string {
  const purchase = context.purchase
  return text
    .replaceAll("{first_name}", firstNameOf(context.name) ?? "there")
    .replaceAll("{name}", context.name?.trim() || "there")
    .replaceAll("{company}", context.company)
    .replaceAll("{product}", purchase?.version ? `${purchase.product ?? "your purchase"} (${purchase.version})` : (purchase?.product ?? "your purchase"))
    .replaceAll("{price}", purchase?.price ?? "")
    .replaceAll("{purchase_date}", purchase?.date ?? "")
    .replaceAll("{warranty_until}", purchase?.warrantyUntil ?? "")
    .replaceAll("{receipt_link}", purchase?.receiptLink ?? "")
    .replaceAll("{review_link}", purchase?.reviewLink ?? "")
    .replace(/ {2,}/g, " ")
    .trim()
}

/** What goes into each blank of the template for this lead: what the owner wrote for it, else what the blank is set to fill by itself. */
export function resolveTemplateValues(variables: TemplateVariable[], configured: Record<string, string> | undefined, context: TokenContext): Record<number, string> {
  const values: Record<number, string> = {}
  for (const variable of variables) {
    const written = configured?.[String(variable.index)]?.trim()
    if (written) values[variable.index] = fillTokens(written, context)
    else if (variable.source === "FIRST_NAME") values[variable.index] = firstNameOf(context.name) ?? "there"
    else if (variable.source === "COMPANY") values[variable.index] = context.company
    else values[variable.index] = ""
  }
  return values
}

/** Blanks the owner still has to fill in when setting up the step, because nothing fills them by itself. */
export function blanksToFill(variables: TemplateVariable[], configured: Record<string, string> | undefined): TemplateVariable[] {
  return variables.filter((variable) => variable.source === "NONE" && !configured?.[String(variable.index)]?.trim())
}

/** A lead can enter a journey if at least one of the ways the journey talks to people can reach them. */
export function reachable(lead: { hasEmail: boolean; hasPhone: boolean }, uses: { email: boolean; whatsapp: boolean }): boolean {
  if (!uses.email && !uses.whatsapp) return true
  return (uses.email && lead.hasEmail) || (uses.whatsapp && lead.hasPhone)
}

/** After a person has been in touch, the journey does not restart at once: it waits at least this long, so a template never lands right on top of their chat. */
export const RESUME_GRACE_MINUTES = 30

export function remainingMinutes(nextRunAt: Date | null, now: Date): number {
  if (!nextRunAt) return 0
  return Math.max(0, Math.ceil((nextRunAt.getTime() - now.getTime()) / 60_000))
}

export function resumeAt(remaining: number | null | undefined, now: Date): Date {
  return new Date(now.getTime() + Math.max(remaining ?? 0, RESUME_GRACE_MINUTES) * 60_000)
}

export const HOLD_REASON_TEXT: Record<string, string> = {
  customer_replied: "the customer wrote back",
  person_contacted: "a team member got in touch",
}

/** Why a lead left a journey, in plain words, for the activity screens. */
export const EXIT_REASON_TEXT: Record<string, string> = {
  lead_closed: "The lead was won or lost",
  call_logged: "A call was logged",
  meeting_booked: "A meeting was booked",
  no_email: "No email address",
  no_phone: "No usable phone number",
  no_whatsapp: "Not on WhatsApp",
  opted_out: "Opted out of WhatsApp",
  no_permission: "Has not agreed to WhatsApp offers",
  unsubscribed: "Unsubscribed from email",
  bounced: "Email bounced",
  stopped_by_person: "Stopped by a team member",
  switched_plan: "Moved to another plan",
  purchased: "Bought, so the sales plan stopped",
}
