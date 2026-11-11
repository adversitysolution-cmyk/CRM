import { z } from "zod"
import type { Plan } from "@prisma/client"

/**
 * What a plan includes, in one place. Pure code (no database, no server-only imports) so the same
 * rules run in server actions, server components and client components.
 */

export type FeatureGroup = "Lead actions" | "WhatsApp"

export const FEATURE_CATALOGUE = [
  { key: "WHATSAPP", label: "WhatsApp messages from a lead", description: "Message a lead on WhatsApp from their page and from stage rules.", group: "Lead actions" },
  { key: "EMAIL", label: "Email from a lead", description: "Send emails from a lead's page and from stage rules.", group: "Lead actions" },
  { key: "MEETING", label: "Meetings", description: "Book and run meetings with leads.", group: "Lead actions" },
  { key: "QUOTATION", label: "Quotations", description: "Create and send quotation PDFs.", group: "Lead actions" },
  { key: "PAYMENT", label: "Payment links", description: "Collect payments from a lead's page.", group: "Lead actions" },
  { key: "WEBHOOK", label: "Webhooks", description: "Send lead events to other systems.", group: "Lead actions" },
  { key: "WA_CAMPAIGNS", label: "WhatsApp templates and campaigns", description: "Create approved templates and send them to a list.", group: "WhatsApp" },
  { key: "WA_JOURNEYS", label: "WhatsApp in journeys", description: "Use a WhatsApp step inside journeys and stage rules.", group: "WhatsApp" },
  { key: "WA_CHATBOT", label: "WhatsApp chatbot", description: "Menu and button flows that answer customers automatically.", group: "WhatsApp" },
  { key: "WA_AI_AGENT", label: "AI chat agent", description: "An AI agent that answers WhatsApp chats using your products.", group: "WhatsApp" },
] as const satisfies readonly { key: string; label: string; description: string; group: FeatureGroup }[]

export type FeatureKey = (typeof FEATURE_CATALOGUE)[number]["key"]
export const FEATURE_KEYS: readonly string[] = FEATURE_CATALOGUE.map((feature) => feature.key)

export const LIMIT_CATALOGUE = [
  { key: "waNumbers", label: "WhatsApp numbers", description: "How many WhatsApp numbers the client can connect.", unit: "numbers" },
  { key: "waAgents", label: "People who can chat on WhatsApp", description: "Team members allowed to use WhatsApp chat.", unit: "people" },
  { key: "waTemplates", label: "Message templates", description: "Templates the client can keep.", unit: "templates" },
  { key: "waCampaignsPerMonth", label: "WhatsApp campaigns a month", description: "Campaigns that can be sent in a calendar month.", unit: "campaigns" },
  { key: "waMarketingPerMonth", label: "Marketing messages a month", description: "Marketing template messages that can be sent in a calendar month.", unit: "messages" },
  { key: "waBotFlows", label: "Chatbot flows", description: "Chatbot flows the client can have switched on.", unit: "flows" },
] as const satisfies readonly { key: string; label: string; description: string; unit: string }[]

export type LimitKey = (typeof LIMIT_CATALOGUE)[number]["key"]
export const LIMIT_KEYS: readonly string[] = LIMIT_CATALOGUE.map((limit) => limit.key)

/** A limit of null means "no limit". */
export type Limits = Record<string, number | null>

export type Entitlements = {
  planId: string | null
  planKey: string
  planName: string
  versionId: string | null
  version: number
  priceMonthly: number | null
  features: string[]
  limits: Limits
}

/** What the three original plans included before plans became editable. Used only if a client has no plan row yet. */
const ORIGINAL_FEATURES: Record<Plan, string[]> = {
  BASIC: ["WHATSAPP", "EMAIL"],
  PRO: ["WHATSAPP", "EMAIL", "MEETING", "QUOTATION"],
  ENTERPRISE: ["WHATSAPP", "EMAIL", "MEETING", "QUOTATION", "PAYMENT", "WEBHOOK"],
}
const ORIGINAL_NAME: Record<Plan, string> = { BASIC: "Basic", PRO: "Pro", ENTERPRISE: "Enterprise" }

export function fallbackEntitlements(plan: Plan): Entitlements {
  return { planId: null, planKey: plan, planName: ORIGINAL_NAME[plan], versionId: null, version: 0, priceMonthly: null, features: ORIGINAL_FEATURES[plan], limits: {} }
}

export function normaliseLimits(raw: unknown): Limits {
  const limits: Limits = {}
  if (typeof raw !== "object" || raw === null) return limits
  for (const key of LIMIT_KEYS) {
    const value = (raw as Record<string, unknown>)[key]
    if (value === null) limits[key] = null
    else if (typeof value === "number" && Number.isFinite(value) && value >= 0) limits[key] = Math.floor(value)
  }
  return limits
}

export function entitlementsFromVersion(
  plan: { id: string; key: string; name: string },
  version: { id: string; version: number; features: string[]; limits: unknown; priceMonthly: unknown },
): Entitlements {
  return {
    planId: plan.id,
    planKey: plan.key,
    planName: plan.name,
    versionId: version.id,
    version: version.version,
    priceMonthly: version.priceMonthly === null || version.priceMonthly === undefined ? null : Number(version.priceMonthly),
    features: version.features.filter((feature) => FEATURE_KEYS.includes(feature)),
    limits: normaliseLimits(version.limits),
  }
}

export function hasFeature(entitlements: Entitlements, feature: string): boolean {
  return entitlements.features.includes(feature)
}

/** The limit for a key: a number, or null for no limit. A key the plan never mentions has no limit. */
export function limitOf(entitlements: Entitlements, key: string): number | null {
  const value = entitlements.limits[key]
  return value === undefined ? null : value
}

export function isLimitReached(used: number, limit: number | null): boolean {
  return limit !== null && used >= limit
}

export function remainingUnder(used: number, limit: number | null): number | null {
  return limit === null ? null : Math.max(0, limit - used)
}

const price = z.preprocess((value) => (value === "" || value === undefined ? null : value), z.coerce.number().min(0).max(10_000_000).nullable())
const limitValue = z.preprocess((value) => (value === "" || value === undefined ? null : value), z.coerce.number().int().min(0).max(100_000_000).nullable())

export const planEditSchema = z.object({
  name: z.string().trim().min(2, "Give the plan a name").max(60),
  description: z.string().trim().max(200).default(""),
  priceMonthly: price,
  features: z.array(z.string()).transform((list) => [...new Set(list)].filter((key) => FEATURE_KEYS.includes(key))),
  limits: z.record(z.string(), limitValue).transform((record) => {
    const out: Limits = {}
    for (const key of LIMIT_KEYS) if (key in record) out[key] = record[key] ?? null
    return out
  }),
  note: z.string().trim().max(200).optional().default(""),
})
export type PlanEditInput = z.infer<typeof planEditSchema>

export type PlanChange = {
  featuresAdded: string[]
  featuresRemoved: string[]
  limitChanges: { key: string; from: number | null; to: number | null }[]
  price: { from: number | null; to: number | null } | null
  nothing: boolean
}

/** Plain description of what an edit changes, shown to the super admin before they save. */
export function describeChange(
  before: { features: string[]; limits: Limits; priceMonthly: number | null },
  after: { features: string[]; limits: Limits; priceMonthly: number | null },
): PlanChange {
  const featuresAdded = after.features.filter((feature) => !before.features.includes(feature))
  const featuresRemoved = before.features.filter((feature) => !after.features.includes(feature))
  const limitChanges = LIMIT_KEYS.flatMap((key) => {
    const from = before.limits[key] === undefined ? null : before.limits[key]
    const to = after.limits[key] === undefined ? null : after.limits[key]
    return from === to ? [] : [{ key, from, to }]
  })
  const priceChanged = before.priceMonthly !== after.priceMonthly
  return {
    featuresAdded,
    featuresRemoved,
    limitChanges,
    price: priceChanged ? { from: before.priceMonthly, to: after.priceMonthly } : null,
    nothing: featuresAdded.length === 0 && featuresRemoved.length === 0 && limitChanges.length === 0 && !priceChanged,
  }
}

export function featureLabel(key: string): string {
  return FEATURE_CATALOGUE.find((feature) => feature.key === key)?.label ?? key
}
export function limitLabel(key: string): string {
  return LIMIT_CATALOGUE.find((limit) => limit.key === key)?.label ?? key
}

/** "No limit" or the number, for screens. */
export function formatLimit(value: number | null | undefined): string {
  return value === null || value === undefined ? "No limit" : value.toLocaleString("en-IN")
}

/** Slug used for the key of a custom plan. */
export function customPlanKey(name: string, taken: Iterable<string>): string {
  const base = `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "plan"}`
  const used = new Set(taken)
  if (!used.has(base)) return base
  for (let n = 2; n < 1000; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`
  return `${base}-${Date.now()}`
}
