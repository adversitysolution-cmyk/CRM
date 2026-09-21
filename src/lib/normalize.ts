const MAX_VALUE_LENGTH = 2000
const MAX_FIELDS_PER_LEAD = 60
const MAX_LEADS_PER_REQUEST = 100

export type NormalizedLead = {
  externalId: string | null
  name: string | null
  email: string | null
  phone: string | null
  data: Record<string, string>
}

function slugKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")
}

function toStringValue(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed === "" ? null : trimmed.slice(0, MAX_VALUE_LENGTH)
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value)
  }
  if (Array.isArray(value)) {
    const joined = value
      .filter((v) => v !== null && v !== undefined)
      .map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v)))
      .join(", ")
    return joined === "" ? null : joined.slice(0, MAX_VALUE_LENGTH)
  }
  if (typeof value === "object") {
    return JSON.stringify(value).slice(0, MAX_VALUE_LENGTH)
  }
  return null
}

/** Flattens an arbitrary object shape into Record<string,string>, dropping empties. Keys are slugified. */
function flatten(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  let count = 0
  for (const [key, rawValue] of Object.entries(input)) {
    if (count >= MAX_FIELDS_PER_LEAD) break
    const value = toStringValue(rawValue)
    if (value === null) continue
    const key2 = slugKey(key) || key
    if (!(key2 in out)) count++
    out[key2] = value
  }
  return out
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value)
}

function isPhone(value: string): boolean {
  const stripped = value.replace(/[\s\-()]/g, "")
  const digits = stripped.startsWith("+") ? stripped.slice(1) : stripped
  if (!/^\d+$/.test(digits)) return false
  return digits.length >= 7 && digits.length <= 15
}

function normalizePhone(value: string): string {
  const stripped = value.replace(/[\s\-()]/g, "")
  return stripped
}

const EXTERNAL_ID_KEYS = [
  "leadgen_id",
  "lead_id",
  "response_id",
  "submission_id",
  "entry_id",
  "id",
]

const NAME_EXACT_KEYS = [
  "name",
  "full_name",
  "fullname",
  "your_name",
  "customer_name",
  "contact_name",
  "lead_name",
  "student_name",
  "candidate_name",
]

const NAME_EXCLUDE_WORDS = [
  "company",
  "business",
  "organi",
  "user",
  "file",
  "page",
  "campaign",
  "form",
  "ad",
  "product",
  "brand",
]

const EMAIL_KEY_PARTS = ["email", "e_mail"]
const PHONE_KEY_PARTS = [
  "phone",
  "mobile",
  "whatsapp",
  "cell",
  "telephone",
  "contact_no",
  "contact_number",
]

function findExternalId(fields: Record<string, string>): {
  key: string | null
  value: string | null
} {
  const bySlug = new Map<string, string>()
  for (const key of Object.keys(fields)) bySlug.set(slugKey(key), key)
  for (const candidate of EXTERNAL_ID_KEYS) {
    const originalKey = bySlug.get(candidate)
    if (originalKey) return { key: originalKey, value: fields[originalKey] }
  }
  return { key: null, value: null }
}

function findName(fields: Record<string, string>): { keys: string[]; value: string | null } {
  const entries = Object.entries(fields).map(([key, value]) => ({
    key,
    slug: slugKey(key),
    value,
  }))

  // 1) exact key match
  for (const exact of NAME_EXACT_KEYS) {
    const hit = entries.find((e) => e.slug === exact)
    if (hit) return { keys: [hit.key], value: hit.value }
  }

  // 2) first + last name join
  const firstEntry = entries.find(
    (e) => e.slug.includes("first") && e.slug.includes("name")
  )
  const lastEntry = entries.find(
    (e) =>
      (e.slug.includes("last") || e.slug.includes("surname")) &&
      e.slug.includes("name")
  )
  if (firstEntry && lastEntry) {
    return {
      keys: [firstEntry.key, lastEntry.key],
      value: `${firstEntry.value} ${lastEntry.value}`.trim(),
    }
  }

  // 3) first key containing "name" with no excluded word as a full underscore-word
  for (const entry of entries) {
    if (!entry.slug.includes("name")) continue
    const words = entry.slug.split("_")
    const excluded = words.some((w) =>
      NAME_EXCLUDE_WORDS.some((bad) => w === bad || (bad === "organi" && w.startsWith("organi")))
    )
    if (!excluded) return { keys: [entry.key], value: entry.value }
  }

  return { keys: [], value: null }
}

function findEmail(fields: Record<string, string>): { key: string | null; value: string | null } {
  for (const [key, value] of Object.entries(fields)) {
    const slug = slugKey(key)
    if (EMAIL_KEY_PARTS.some((p) => slug.includes(p)) && isEmail(value)) {
      return { key, value: value.trim().toLowerCase() }
    }
  }
  for (const [key, value] of Object.entries(fields)) {
    if (isEmail(value)) return { key, value: value.trim().toLowerCase() }
  }
  return { key: null, value: null }
}

function findPhone(fields: Record<string, string>): { key: string | null; value: string | null } {
  for (const [key, value] of Object.entries(fields)) {
    const slug = slugKey(key)
    if (PHONE_KEY_PARTS.some((p) => slug.includes(p)) && isPhone(value)) {
      return { key, value: normalizePhone(value) }
    }
  }
  return { key: null, value: null }
}

function normalizeOne(rawFields: Record<string, unknown>): NormalizedLead | null {
  const fields = flatten(rawFields)

  const externalId = findExternalId(fields)
  const name = findName(fields)
  const email = findEmail(fields)
  const phone = findPhone(fields)

  const usedKeys = new Set<string>(
    [externalId.key, ...name.keys, email.key, phone.key].filter(
      (k): k is string => !!k
    )
  )

  const data: Record<string, string> = {}
  for (const [key, value] of Object.entries(fields)) {
    if (usedKeys.has(key)) continue
    data[key] = value
  }

  if (!name.value && !email.value && !phone.value && Object.keys(data).length === 0) {
    return null
  }

  return {
    externalId: externalId.value,
    name: name.value,
    email: email.value,
    phone: phone.value,
    data,
  }
}

function detectItems(input: unknown): Record<string, unknown>[] {
  if (Array.isArray(input)) {
    return input.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
  }

  if (typeof input !== "object" || input === null) return []
  const obj = input as Record<string, unknown>

  if (Array.isArray(obj.leads)) {
    return obj.leads.filter(
      (x): x is Record<string, unknown> => typeof x === "object" && x !== null
    )
  }

  if (obj.answers && typeof obj.answers === "object" && !Array.isArray(obj.answers)) {
    const { answers, ...rest } = obj
    return [{ ...rest, ...(answers as Record<string, unknown>) }]
  }

  if (Array.isArray(obj.field_data)) {
    const fields: Record<string, unknown> = {}
    for (const entry of obj.field_data as Array<{ name?: string; values?: unknown[] }>) {
      if (!entry || typeof entry !== "object" || !entry.name) continue
      const values = Array.isArray(entry.values) ? entry.values : []
      fields[entry.name] = values.join(", ")
    }
    for (const key of ["id", "leadgen_id", "created_time"]) {
      if (key in obj) fields[key] = obj[key]
    }
    return [fields]
  }

  if (Array.isArray(obj.user_column_data)) {
    const fields: Record<string, unknown> = {}
    for (const entry of obj.user_column_data as Array<{
      column_id?: string
      string_value?: unknown
    }>) {
      if (!entry || typeof entry !== "object" || !entry.column_id) continue
      fields[entry.column_id.toLowerCase()] = entry.string_value
    }
    for (const key of ["lead_id", "campaign_id", "form_id", "gcl_id"]) {
      if (key in obj) fields[key] = obj[key]
    }
    return [fields]
  }

  return [obj]
}

/** Pure function: normalizes an arbitrary payload shape into zero or more leads. No DB access. */
export function normalizePayload(input: unknown): NormalizedLead[] {
  if (typeof input === "string" || typeof input === "number" || typeof input === "boolean") {
    return []
  }
  if (input === null || input === undefined) return []

  const items = detectItems(input).slice(0, MAX_LEADS_PER_REQUEST)
  const results: NormalizedLead[] = []
  for (const item of items) {
    const lead = normalizeOne(item)
    if (lead) results.push(lead)
  }
  return results
}

export { isEmail, isPhone, normalizePhone }
