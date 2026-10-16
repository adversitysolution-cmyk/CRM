import { z } from "zod"

/**
 * If/else conditions on a lead. Pure and client-safe so the builder can show
 * what is incomplete while the engine evaluates the very same rules.
 */
const ids = z.array(z.string().min(1).max(64)).max(50)
export const conditionRuleSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("stage"), op: z.enum(["in", "not_in"]), values: ids }).strict(),
  z.object({ field: z.literal("source"), op: z.enum(["in", "not_in"]), values: ids }).strict(),
  z.object({ field: z.literal("assigned"), op: z.enum(["set", "empty"]) }).strict(),
  z.object({ field: z.literal("phone"), op: z.enum(["set", "empty"]) }).strict(),
  z.object({ field: z.literal("email"), op: z.enum(["contains", "not_contains"]), text: z.string().trim().max(100) }).strict(),
  z.object({ field: z.literal("value"), op: z.enum(["gt", "lt", "eq"]), number: z.number().finite().min(-1e12).max(1e12) }).strict(),
  z.object({ field: z.literal("clicked"), op: z.enum(["true", "false"]) }).strict(),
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
  { field: "assigned", label: "Assigned to someone" },
  { field: "phone", label: "Has a phone number" },
  { field: "email", label: "Email address" },
  { field: "value", label: "Deal value" },
  { field: "clicked", label: "Clicked an email in this journey" },
  { field: "data", label: "Form answer / lead field" },
]

export function defaultRule(field: ConditionRule["field"]): ConditionRule {
  switch (field) {
    case "stage": case "source": return { field, op: "in", values: [] }
    case "assigned": case "phone": return { field, op: "set" }
    case "email": return { field, op: "contains", text: "" }
    case "value": return { field, op: "gt", number: 0 }
    case "clicked": return { field, op: "true" }
    case "data": return { field, key: "", op: "equals", text: "" }
  }
}

/** Why a rule can't be used yet, or null when it is complete. */
export function ruleProblem(rule: ConditionRule): string | null {
  switch (rule.field) {
    case "stage": return rule.values.length ? null : "Choose at least one stage"
    case "source": return rule.values.length ? null : "Choose at least one source"
    case "email": return rule.text ? null : "Enter the text to look for in the email"
    case "data":
      if (!rule.key) return "Enter the field name"
      if ((rule.op === "equals" || rule.op === "contains") && !rule.text) return "Enter the value to compare"
      return null
    default: return null
  }
}

export type ConditionContext = {
  lead: { stageId: string | null; sourceId: string | null; assignedToId: string | null; phone: string | null; email: string | null; value: number | null; data: unknown }
  /** Has the lead really clicked an email of this journey? Computed only if a rule needs it. */
  clicked: boolean
}

const text = (value: unknown) => (typeof value === "string" ? value : typeof value === "number" || typeof value === "boolean" ? String(value) : "")

function ruleHolds(rule: ConditionRule, ctx: ConditionContext): boolean {
  const lead = ctx.lead
  switch (rule.field) {
    case "stage": return (lead.stageId !== null && rule.values.includes(lead.stageId)) === (rule.op === "in")
    case "source": return (lead.sourceId !== null && rule.values.includes(lead.sourceId)) === (rule.op === "in")
    case "assigned": return (lead.assignedToId !== null) === (rule.op === "set")
    case "phone": return (!!lead.phone?.trim()) === (rule.op === "set")
    case "email": return (lead.email ?? "").toLowerCase().includes(rule.text.toLowerCase()) === (rule.op === "contains")
    case "value":
      if (lead.value === null) return false
      return rule.op === "gt" ? lead.value > rule.number : rule.op === "lt" ? lead.value < rule.number : lead.value === rule.number
    case "clicked": return ctx.clicked === (rule.op === "true")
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

export const needsClickHistory = (config: unknown) => {
  const parsed = conditionConfigSchema.safeParse(config)
  return parsed.success && parsed.data.rules.some((rule) => rule.field === "clicked")
}
