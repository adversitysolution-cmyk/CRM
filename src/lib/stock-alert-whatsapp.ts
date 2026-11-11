import { z } from "zod"
import { firstNameOf, type TemplateVariable } from "@/lib/whatsapp/templates"

/**
 * Telling people about a product over WhatsApp: which template, what goes in its blanks, and who may be messaged.
 * Pure code, so the rules can be tested without a database.
 */

const configured = z.object({ templateId: z.string().min(1).max(64), values: z.record(z.string().regex(/^\d{1,2}$/), z.string().trim().max(200)).optional() }).strict()
export const alertWhatsAppSchema = z.object({ restock: configured.optional(), priceDrop: configured.optional() }).strict()
export type AlertWhatsAppConfig = z.infer<typeof alertWhatsAppSchema>
export type AlertWhatsAppSetup = z.infer<typeof configured>

/** Reads what is stored. Anything malformed means "not set up", never an error. */
export function parseAlertWhatsApp(raw: unknown): AlertWhatsAppConfig {
  const parsed = alertWhatsAppSchema.safeParse(raw)
  return parsed.success ? parsed.data : {}
}

export const ALERT_TOKENS = [
  { token: "{first_name}", description: "The person's first name" },
  { token: "{name}", description: "The person's full name" },
  { token: "{product}", description: "The product name" },
  { token: "{version}", description: "The version they asked for, like 16 GB / 512 GB" },
  { token: "{price}", description: "The price now" },
  { token: "{old_price}", description: "The price before (price drops)" },
  { token: "{link}", description: "A link to the product page that shows when they open it" },
  { token: "{company}", description: "Your company name" },
] as const

export type AlertContext = { name: string | null; company: string; product: string; version: string; price: string | null; oldPrice: string | null; link: string | null }

export function fillAlertTokens(text: string, context: AlertContext): string {
  return text
    .replaceAll("{first_name}", firstNameOf(context.name) ?? "there")
    .replaceAll("{name}", context.name?.trim() || "there")
    .replaceAll("{product}", context.product)
    .replaceAll("{version}", context.version || context.product)
    .replaceAll("{price}", context.price ?? "")
    .replaceAll("{old_price}", context.oldPrice ?? "")
    .replaceAll("{link}", context.link ?? "")
    .replaceAll("{company}", context.company)
    .replace(/ {2,}/g, " ")
    .trim()
}

/** What goes in each blank for one person. A blank that ends up empty is left empty so the send is refused instead of sending a gap. */
export function resolveAlertValues(variables: TemplateVariable[], setup: AlertWhatsAppSetup | undefined, context: AlertContext): Record<number, string> {
  const values: Record<number, string> = {}
  for (const variable of variables) {
    const written = setup?.values?.[String(variable.index)]?.trim()
    if (written) values[variable.index] = fillAlertTokens(written, context)
    else if (variable.source === "FIRST_NAME") values[variable.index] = firstNameOf(context.name) ?? "there"
    else if (variable.source === "COMPANY") values[variable.index] = context.company
    else values[variable.index] = ""
  }
  return values
}

/** Blanks the owner still has to fill in when setting this up. */
export function blanksLeft(variables: TemplateVariable[], setup: AlertWhatsAppSetup | undefined): TemplateVariable[] {
  return variables.filter((variable) => variable.source === "NONE" && !setup?.values?.[String(variable.index)]?.trim())
}

export type ContactFlags = { blockedAt: Date | null; optOutAt: Date | null; notOnWhatsAppAt: Date | null; optInAt: Date | null; lastInboundAt: Date | null }
export type WhatsAppReach = { ok: true } | { ok: false; reason: string }

/**
 * May this person be messaged on WhatsApp about a product they asked for? Never if they blocked, opted out, or are not on WhatsApp.
 * Otherwise only if they agreed to WhatsApp messages (a ticked box on a form) or have written to us themselves.
 */
export function whatsappReach(contact: ContactFlags | null): WhatsAppReach {
  if (!contact) return { ok: false, reason: "Has not agreed to WhatsApp messages" }
  if (contact.blockedAt) return { ok: false, reason: "Blocked on WhatsApp" }
  if (contact.optOutAt) return { ok: false, reason: "Opted out of WhatsApp" }
  if (contact.notOnWhatsAppAt) return { ok: false, reason: "Not on WhatsApp" }
  if (!contact.optInAt && !contact.lastInboundAt) return { ok: false, reason: "Has not agreed to WhatsApp messages" }
  return { ok: true }
}

/** WhatsApp first, because it is read; email when WhatsApp is not possible. Null means there is no way to tell this person. */
export function chooseChannel(reach: { whatsapp: boolean; email: boolean }): "WHATSAPP" | "EMAIL" | null {
  if (reach.whatsapp) return "WHATSAPP"
  if (reach.email) return "EMAIL"
  return null
}

/** A price drop is worth telling people about once it is at least this much. Smaller changes are ignored, so a small edit never messages anyone. */
export const MIN_PRICE_DROP_PERCENT = 3

export function priceDropPercent(oldPrice: number | null | undefined, newPrice: number | null | undefined): number | null {
  if (oldPrice === null || oldPrice === undefined || newPrice === null || newPrice === undefined) return null
  if (!(oldPrice > 0) || newPrice >= oldPrice) return null
  return Math.round(((oldPrice - newPrice) / oldPrice) * 1000) / 10
}

export const isWorthTellingAbout = (oldPrice: number | null | undefined, newPrice: number | null | undefined) => {
  const percent = priceDropPercent(oldPrice, newPrice)
  return percent !== null && percent >= MIN_PRICE_DROP_PERCENT
}

/** The few reasons people give for not buying yet, in the words the team uses. */
export const BARRIERS = [
  { key: "PRICE", label: "Price is too high", hint: "They like it but it costs too much." },
  { key: "COMPARING", label: "Comparing options", hint: "They are looking at other shops or products." },
  { key: "TIMING", label: "Not ready yet", hint: "They want it later, or need time to decide." },
  { key: "STOCK", label: "Waiting for stock", hint: "The version they want is not available." },
  { key: "TRUST", label: "Needs reassurance", hint: "Worried about warranty, service or the shop." },
  { key: "OTHER", label: "Something else", hint: "Another reason." },
] as const
export type BarrierKey = (typeof BARRIERS)[number]["key"]
export const BARRIER_KEYS: readonly string[] = BARRIERS.map((barrier) => barrier.key)
export const barrierLabel = (key: string | null | undefined) => BARRIERS.find((barrier) => barrier.key === key)?.label ?? null
