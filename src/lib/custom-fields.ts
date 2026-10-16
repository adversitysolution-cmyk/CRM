import { z } from "zod"

/**
 * The "fields engine". A company defines an extra detail once (its label, type and choices); each record
 * then keeps only its own answers. Customers use it today and products will use it for their options.
 */
export const CUSTOM_FIELD_TYPES = ["TEXT", "NUMBER", "DATE", "SELECT", "MULTI_SELECT"] as const
export type CustomFieldTypeName = (typeof CUSTOM_FIELD_TYPES)[number]

export const CUSTOM_FIELD_TYPE_LABEL: Record<CustomFieldTypeName, string> = {
  TEXT: "Text",
  NUMBER: "Number",
  DATE: "Date",
  SELECT: "Choose one",
  MULTI_SELECT: "Choose several",
}

export const MAX_CUSTOM_FIELDS = 40
const MAX_TEXT = 500
const MAX_OPTIONS = 50

export type CustomFieldDef = {
  id: string
  key: string
  label: string
  type: CustomFieldTypeName
  options: string[]
}

export type CustomValue = string | number | string[]
export type CustomValues = Record<string, CustomValue>

const isChoice = (type: CustomFieldTypeName) => type === "SELECT" || type === "MULTI_SELECT"

export const customFieldInputSchema = z
  .object({
    label: z.string().trim().min(1, "Give the detail a name").max(60, "Keep the name under 60 characters"),
    type: z.enum(CUSTOM_FIELD_TYPES),
    options: z.array(z.string().trim().min(1).max(60, "Keep each choice under 60 characters")).max(MAX_OPTIONS).default([]),
  })
  .superRefine((value, ctx) => {
    if (!isChoice(value.type)) return
    const unique = new Set(value.options.map((option) => option.toLowerCase()))
    if (value.options.length < 2) ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least two choices" })
    else if (unique.size !== value.options.length) ctx.addIssue({ code: "custom", path: ["options"], message: "Each choice must be different" })
  })

export type CustomFieldInput = z.infer<typeof customFieldInputSchema>

/** A stable key from a label: "Preferred brand" becomes "preferred_brand". */
export function slugifyFieldKey(label: string) {
  return label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "detail"
}

/** The first key not already taken: "budget", then "budget_2", "budget_3"… */
export function uniqueFieldKey(label: string, taken: Iterable<string>) {
  const used = new Set(taken)
  const base = slugifyFieldKey(label)
  if (!used.has(base)) return base
  for (let n = 2; ; n++) {
    const candidate = `${base.slice(0, 36)}_${n}`
    if (!used.has(candidate)) return candidate
  }
}

export function parseOptions(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isRealDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/**
 * Checks the answers against the field definitions. Blank answers are left out, unknown keys are ignored,
 * and every problem is reported against the field it belongs to, so the same rules apply wherever a value
 * comes from (the form, an import, the API).
 */
export function parseCustomValues(defs: CustomFieldDef[], raw: Record<string, unknown> | undefined) {
  const values: CustomValues = {}
  const errors: Record<string, string> = {}
  for (const def of defs) {
    const input = raw?.[def.key]
    if (input === undefined || input === null || input === "" || (Array.isArray(input) && input.length === 0)) continue
    switch (def.type) {
      case "TEXT": {
        const text = String(input).trim()
        if (!text) break
        if (text.length > MAX_TEXT) errors[def.key] = `${def.label} must be under ${MAX_TEXT} characters`
        else values[def.key] = text
        break
      }
      case "NUMBER": {
        const text = typeof input === "string" ? input.trim().replace(/,/g, "") : input
        const number = typeof text === "number" ? text : text === "" ? NaN : Number(text)
        if (!Number.isFinite(number)) errors[def.key] = `${def.label} must be a number`
        else values[def.key] = number
        break
      }
      case "DATE": {
        const text = String(input).trim()
        if (!isRealDate(text)) errors[def.key] = `${def.label} must be a valid date`
        else values[def.key] = text
        break
      }
      case "SELECT": {
        const text = String(input).trim()
        const match = def.options.find((option) => option.toLowerCase() === text.toLowerCase())
        if (!match) errors[def.key] = `Choose one of the listed options for ${def.label}`
        else values[def.key] = match
        break
      }
      case "MULTI_SELECT": {
        const list = (Array.isArray(input) ? input : [input]).map((item) => String(item).trim())
        const matched = list.map((item) => def.options.find((option) => option.toLowerCase() === item.toLowerCase()))
        if (matched.some((item) => !item)) errors[def.key] = `Choose only the listed options for ${def.label}`
        else values[def.key] = [...new Set(matched as string[])]
        break
      }
    }
  }
  return { values, errors }
}

/** How a stored answer reads on screen. */
export function displayCustomValue(def: Pick<CustomFieldDef, "type">, value: unknown): string {
  if (value === undefined || value === null || value === "") return ""
  if (Array.isArray(value)) return value.join(", ")
  if (def.type === "DATE" && typeof value === "string" && isRealDate(value)) {
    return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
  }
  return String(value)
}
