import { z } from "zod"
import { barrierLabel } from "@/lib/stock-alert-whatsapp"

/**
 * If/else conditions on a lead. Pure and client-safe so the builder can show
 * what is incomplete while the engine evaluates the very same rules.
 */
const ids = z.array(z.string().min(1).max(64)).max(50)
export const conditionRuleSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("stage"), op: z.enum(["in", "not_in"]), values: ids }).strict(),
  z.object({ field: z.literal("source"), op: z.enum(["in", "not_in"]), values: ids }).strict(),
  z.object({ field: z.literal("pipeline"), op: z.enum(["in", "not_in"]), values: ids }).strict(),
  z.object({ field: z.literal("interest"), op: z.enum(["in", "not_in"]), values: ids }).strict(),
  z.object({ field: z.literal("purchased"), op: z.enum(["in", "not_in"]), values: ids }).strict(),
  z.object({ field: z.literal("barrier"), op: z.enum(["in", "not_in"]), values: ids }).strict(),
  z.object({ field: z.literal("assigned"), op: z.enum(["set", "empty"]) }).strict(),
  z.object({ field: z.literal("phone"), op: z.enum(["set", "empty"]) }).strict(),
  z.object({ field: z.literal("email"), op: z.enum(["contains", "not_contains"]), text: z.string().trim().max(100) }).strict(),
  z.object({ field: z.literal("value"), op: z.enum(["gt", "lt", "eq"]), number: z.number().finite().min(-1e12).max(1e12) }).strict(),
  z.object({ field: z.literal("clicked"), op: z.enum(["true", "false"]) }).strict(),
  /** Real clicks on email links since joining the journey, optionally only links whose address contains some text. */
  z.object({ field: z.literal("click_count"), op: z.literal("gte"), number: z.number().int().min(1).max(100), contains: z.string().trim().max(200).optional() }).strict(),
  z.object({ field: z.literal("link_opened"), op: z.enum(["true", "false"]) }).strict(),
  z.object({ field: z.literal("visited_site"), op: z.enum(["true", "false"]) }).strict(),
  z.object({ field: z.literal("replied"), op: z.enum(["true", "false"]) }).strict(),
  z.object({ field: z.literal("data"), key: z.string().trim().max(60), op: z.enum(["equals", "contains", "set", "empty"]), text: z.string().trim().max(200).optional() }).strict(),
])
export type ConditionRule = z.infer<typeof conditionRuleSchema>

export const MAX_CONDITION_RULES = 10
export const conditionConfigSchema = z.object({
  match: z.enum(["all", "any"]),
  rules: z.array(conditionRuleSchema).max(MAX_CONDITION_RULES),
}).strict()
export type ConditionConfig = z.infer<typeof conditionConfigSchema>

export const CONDITION_FIELDS: { field: ConditionRule["field"]; label: string }[] = [
  { field: "stage", label: "Pipeline stage" },
  { field: "source", label: "Lead source" },
  { field: "pipeline", label: "Pipeline" },
  { field: "interest", label: "Product they asked about" },
  { field: "purchased", label: "Product they bought" },
  { field: "barrier", label: "What is holding them back" },
  { field: "assigned", label: "Assigned to someone" },
  { field: "phone", label: "Has a phone number" },
  { field: "email", label: "Email address" },
  { field: "value", label: "Deal value" },
  { field: "clicked", label: "Clicked an email in this journey" },
  { field: "click_count", label: "Clicked links this many times or more (since joining)" },
  { field: "link_opened", label: "Opened a product or file link we sent (since joining)" },
  { field: "visited_site", label: "Visited your website since joining" },
  { field: "replied", label: "Wrote back on WhatsApp since joining" },
  { field: "data", label: "Form answer / lead field" },
]

export function defaultRule(field: ConditionRule["field"]): ConditionRule {
  switch (field) {
    case "stage": case "source": case "pipeline": case "interest": case "purchased": case "barrier": return { field, op: "in", values: [] }
    case "assigned": case "phone": return { field, op: "set" }
    case "click_count": return { field, op: "gte", number: 2 }
    case "email": return { field, op: "contains", text: "" }
    case "value": return { field, op: "gt", number: 0 }
    case "clicked": case "link_opened": case "visited_site": case "replied": return { field, op: "true" }
    case "data": return { field, key: "", op: "equals", text: "" }
  }
}

/** Why a rule can't be used yet, or null when it is complete. */
export function ruleProblem(rule: ConditionRule): string | null {
  switch (rule.field) {
    case "stage": return rule.values.length ? null : "Choose at least one stage"
    case "source": return rule.values.length ? null : "Choose at least one source"
    case "pipeline": return rule.values.length ? null : "Choose at least one pipeline"
    case "interest": return rule.values.length ? null : "Choose at least one product"
    case "purchased": return rule.values.length ? null : "Choose at least one product"
    case "barrier": return rule.values.length ? null : "Choose at least one reason"
    case "email": return rule.text ? null : "Enter the text to look for in the email"
    case "data":
      if (!rule.key) return "Enter the field name"
      if ((rule.op === "equals" || rule.op === "contains") && !rule.text) return "Enter the value to compare"
      return null
    default: return null
  }
}

export type ConditionContext = {
  lead: { stageId: string | null; sourceId: string | null; pipelineId?: string | null; barrier?: string | null; assignedToId: string | null; phone: string | null; email: string | null; value: number | null; data: unknown }
  /** Has the lead really clicked an email of this journey? Computed only if a rule needs it. */
  clicked: boolean
  /** The addresses of every real click on this journey's emails, oldest first. Loaded only if a click-count rule needs it. */
  clickUrls?: string[]
  /** Has the lead opened a product or file link a person sent them? Computed only if a rule needs it. */
  linkOpened?: boolean
  visitedSite?: boolean
  /** Has the lead written to us on WhatsApp since joining this journey? Computed only if a rule needs it. */
  replied?: boolean
  /** The products this lead asked about. Computed only if a rule needs it. */
  interestProductIds?: string[]
  /** The products this lead has bought. Computed only if a rule needs it. */
  purchasedProductIds?: string[]
}

/** How many of these clicks were on a link whose address contains the text (every click when no text is given). */
export function countClicks(urls: string[], contains?: string): number {
  const wanted = (contains ?? "").trim().toLowerCase()
  return wanted ? urls.filter((url) => url.toLowerCase().includes(wanted)).length : urls.length
}

const text = (value: unknown) => (typeof value === "string" ? value : typeof value === "number" || typeof value === "boolean" ? String(value) : "")

function ruleHolds(rule: ConditionRule, ctx: ConditionContext): boolean {
  const lead = ctx.lead
  switch (rule.field) {
    case "stage": return (lead.stageId !== null && rule.values.includes(lead.stageId)) === (rule.op === "in")
    case "source": return (lead.sourceId !== null && rule.values.includes(lead.sourceId)) === (rule.op === "in")
    case "pipeline": return (!!lead.pipelineId && rule.values.includes(lead.pipelineId)) === (rule.op === "in")
    case "purchased": return (ctx.purchasedProductIds ?? []).some((id) => rule.values.includes(id)) === (rule.op === "in")
    case "barrier": return (!!lead.barrier && rule.values.includes(lead.barrier)) === (rule.op === "in")
    case "interest": return (ctx.interestProductIds ?? []).some((id) => rule.values.includes(id)) === (rule.op === "in")
    case "assigned": return (lead.assignedToId !== null) === (rule.op === "set")
    case "phone": return (!!lead.phone?.trim()) === (rule.op === "set")
    case "email": return (lead.email ?? "").toLowerCase().includes(rule.text.toLowerCase()) === (rule.op === "contains")
    case "value":
      if (lead.value === null) return false
      return rule.op === "gt" ? lead.value > rule.number : rule.op === "lt" ? lead.value < rule.number : lead.value === rule.number
    case "clicked": return ctx.clicked === (rule.op === "true")
    case "click_count": return countClicks(ctx.clickUrls ?? [], rule.contains) >= rule.number
    case "link_opened": return (ctx.linkOpened ?? false) === (rule.op === "true")
    case "visited_site": return (ctx.visitedSite ?? false) === (rule.op === "true")
    case "replied": return (ctx.replied ?? false) === (rule.op === "true")
    case "data": {
      const data = lead.data && typeof lead.data === "object" && !Array.isArray(lead.data) ? (lead.data as Record<string, unknown>) : {}
      const found = text(Object.prototype.hasOwnProperty.call(data, rule.key) ? data[rule.key] : "").trim()
      if (rule.op === "set") return found !== ""
      if (rule.op === "empty") return found === ""
      const wanted = (rule.text ?? "").toLowerCase()
      return rule.op === "equals" ? found.toLowerCase() === wanted : found.toLowerCase().includes(wanted)
    }
  }
}

/** An empty or unparsable condition never matches, so a broken rule sends leads down "No" rather than guessing. */
export function evaluateCondition(config: unknown, ctx: ConditionContext): boolean {
  const parsed = conditionConfigSchema.safeParse(config)
  if (!parsed.success || parsed.data.rules.length === 0) return false
  const results = parsed.data.rules.map((rule) => ruleHolds(rule, ctx))
  return parsed.data.match === "all" ? results.every(Boolean) : results.some(Boolean)
}

/** Which signals a condition needs, so the engine only looks them up when a rule asks. */
export const neededSignals = (config: unknown) => {
  const parsed = conditionConfigSchema.safeParse(config)
  const rules = parsed.success ? parsed.data.rules : []
  return { linkOpened: rules.some((rule) => rule.field === "link_opened"), visitedSite: rules.some((rule) => rule.field === "visited_site"), replied: rules.some((rule) => rule.field === "replied"), interest: rules.some((rule) => rule.field === "interest"), purchased: rules.some((rule) => rule.field === "purchased") }
}

export const needsClickCount = (config: unknown) => {
  const parsed = conditionConfigSchema.safeParse(config)
  return parsed.success && parsed.data.rules.some((rule) => rule.field === "click_count")
}

export const needsClickHistory = (config: unknown) => {
  const parsed = conditionConfigSchema.safeParse(config)
  return parsed.success && parsed.data.rules.some((rule) => rule.field === "clicked")
}

/**
 * Whether a follow-up plan is meant for this lead. A plan with no rules is for everyone (the default plan),
 * which is the opposite of an If / else step, where nothing to check means "No".
 */
export function planMatches(config: unknown, ctx: ConditionContext): boolean {
  // A plan that has never been given rules is stored as an empty object. That means "everyone".
  if (config === null || config === undefined || (typeof config === "object" && !Array.isArray(config) && Object.keys(config).length === 0)) return true
  const parsed = conditionConfigSchema.safeParse(config)
  if (!parsed.success) return false
  if (parsed.data.rules.length === 0) return true
  return evaluateCondition(parsed.data, ctx)
}

/** The rules of a plan in plain words, for the plans list. */
export function describePlanMatch(config: unknown, names: { stages?: Map<string, string>; sources?: Map<string, string>; pipelines?: Map<string, string>; products?: Map<string, string> } = {}): string {
  const parsed = conditionConfigSchema.safeParse(config)
  if (!parsed.success || parsed.data.rules.length === 0) return "Everyone not matched by an earlier plan"
  const list = (ids: string[], map?: Map<string, string>) => ids.map((id) => map?.get(id) ?? "(removed)").join(" or ")
  const parts = parsed.data.rules.map((rule): string => {
    switch (rule.field) {
      case "stage": return `${rule.op === "in" ? "in stage" : "not in stage"} ${list(rule.values, names.stages)}`
      case "source": return `${rule.op === "in" ? "from" : "not from"} ${list(rule.values, names.sources)}`
      case "pipeline": return `${rule.op === "in" ? "in" : "not in"} ${list(rule.values, names.pipelines)}`
      case "interest": return `${rule.op === "in" ? "asked about" : "did not ask about"} ${list(rule.values, names.products)}`
      case "purchased": return `${rule.op === "in" ? "bought" : "did not buy"} ${list(rule.values, names.products)}`
      case "barrier": return `${rule.op === "in" ? "holding back because of" : "not holding back because of"} ${rule.values.map((key) => barrierLabel(key)?.toLowerCase() ?? key).join(" or ")}`
      case "assigned": return rule.op === "set" ? "has an owner" : "has no owner"
      case "phone": return rule.op === "set" ? "has a phone number" : "has no phone number"
      case "email": return `email ${rule.op === "contains" ? "contains" : "does not contain"} “${rule.text}”`
      case "value": return `deal value ${rule.op === "gt" ? "above" : rule.op === "lt" ? "below" : "equal to"} ${rule.number.toLocaleString("en-IN")}`
      case "clicked": return rule.op === "true" ? "clicked an email" : "has not clicked an email"
      case "click_count": return `clicked ${rule.contains ? `links containing “${rule.contains}”` : "links"} ${rule.number} or more times`
      case "link_opened": return rule.op === "true" ? "opened a link we sent" : "has not opened a link we sent"
      case "visited_site": return rule.op === "true" ? "visited your website" : "has not visited your website"
      case "replied": return rule.op === "true" ? "wrote back on WhatsApp" : "has not written back"
      case "data": return rule.op === "set" ? `“${rule.key}” is filled in` : rule.op === "empty" ? `“${rule.key}” is empty` : `“${rule.key}” ${rule.op === "equals" ? "is" : "contains"} “${rule.text ?? ""}”`
    }
  })
  return parts.join(parsed.data.match === "all" ? " and " : " or ").replace(/^./, (c) => c.toUpperCase())
}
