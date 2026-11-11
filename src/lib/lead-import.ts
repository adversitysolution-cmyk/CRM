import { isEmail } from "@/lib/normalize"
import { checkPhone } from "@/lib/phone"
import { parseCustomValues, type CustomFieldDef, type CustomFieldTypeName } from "@/lib/custom-fields"
import type { CountryCode } from "libphonenumber-js/max"

export const MAX_IMPORT_ROWS = 5000
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024
/** How many rows go to the server in one request (the proxy in front of the app limits request size). */
export const IMPORT_CHUNK_SIZE = 250
const MAX_CELL = 2000

/** What a column of the file becomes. `custom:<key>` fills an existing detail; `new` makes a new detail from the column. */
export type ColumnTarget = "skip" | "name" | "phone" | "email" | "notes" | "interest" | "new" | `custom:${string}`

export type ImportRecord = { name: string; phone: string; email: string; notes: string; interest: string; custom: Record<string, string> }

/** Turns whatever a spreadsheet cell holds into plain text: whole numbers without "9.8E9", dates as 2026-10-13. */
export function cellToString(cell: unknown): string {
  if (cell === null || cell === undefined) return ""
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? "" : cell.toISOString().slice(0, 10)
  if (typeof cell === "number") return Number.isFinite(cell) ? (Number.isInteger(cell) && Math.abs(cell) < 1e21 ? cell.toFixed(0) : String(cell)) : ""
  if (typeof cell === "boolean") return cell ? "true" : "false"
  const text = String(cell).trim().slice(0, MAX_CELL)
  // Some spreadsheet readers hand dates over as midnight timestamps; keep just the day.
  return /^\d{4}-\d{2}-\d{2}T00:00:00(\.0+)?Z$/.test(text) ? text.slice(0, 10) : text
}

const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "")

const NAME_HEADERS = ["name", "fullname", "customername", "contactname", "leadname", "clientname", "studentname", "firstname"]
const PHONE_HEADERS = ["phone", "phonenumber", "mobile", "mobilenumber", "mobileno", "contact", "contactnumber", "contactno", "whatsapp", "whatsappnumber", "cell", "telephone"]
const EMAIL_HEADERS = ["email", "emailid", "emailaddress", "mail", "mailid"]
const INTEREST_HEADERS = ["interestedin", "interest", "interestedproduct", "productinterest", "product", "products", "enquiry", "enquiredproduct", "enquiredfor", "askedabout", "requirement"]
const NOTES_HEADERS = ["notes", "note", "remarks", "remark", "comment", "comments", "message"]

/** Best guess for what each column is, from its heading. Each standard field is used for one column only. */
export function guessTargets(headers: string[], fields: Pick<CustomFieldDef, "key" | "label">[]): ColumnTarget[] {
  const used = new Set<string>()
  return headers.map((header) => {
    const key = norm(header)
    if (!key) return "skip"
    const pick = (target: Exclude<ColumnTarget, "skip" | "new" | `custom:${string}`>, list: string[]): ColumnTarget | null =>
      list.includes(key) && !used.has(target) ? (used.add(target), target) : null
    const standard = pick("name", NAME_HEADERS) ?? pick("phone", PHONE_HEADERS) ?? pick("email", EMAIL_HEADERS) ?? pick("interest", INTEREST_HEADERS) ?? pick("notes", NOTES_HEADERS)
    if (standard) return standard
    const field = fields.find((item) => norm(item.label) === key || norm(item.key) === key)
    if (field && !used.has(`custom:${field.key}`)) {
      used.add(`custom:${field.key}`)
      return `custom:${field.key}` as const
    }
    return "skip"
  })
}

/** Removes currency signs and spaces so "₹ 10,000" can be read as a number. */
export function cleanNumberText(text: string) {
  return text.replace(/[₹$€£\s]/g, "")
}

/** For a column that becomes a new detail: Number if every answer is a number, Date if every answer is a date, else Text. */
export function guessDetailType(values: string[]): CustomFieldTypeName {
  const filled = values.map((value) => value.trim()).filter(Boolean)
  if (filled.length === 0) return "TEXT"
  if (filled.every((value) => /^\d{4}-\d{2}-\d{2}$/.test(value))) return "DATE"
  if (filled.every((value) => /^-?\d+(\.\d+)?$/.test(cleanNumberText(value).replace(/,/g, "")))) return "NUMBER"
  return "TEXT"
}

/**
 * Builds the records to send from the file's rows. `keyForNew` gives the key of the detail created for a "new" column.
 * Rows with nothing at all in the mapped columns are left out.
 */
export function buildRecords(rows: string[][], targets: ColumnTarget[], keyForNew: (column: number) => string | null) {
  const records: ImportRecord[] = []
  /** The line each record came from in the file (the header is line 1), for telling people which row has a problem. */
  const lines: number[] = []
  for (const [rowIndex, row] of rows.entries()) {
    const record: ImportRecord = { name: "", phone: "", email: "", notes: "", interest: "", custom: {} }
    targets.forEach((target, column) => {
      const value = (row[column] ?? "").trim()
      if (!value || target === "skip") return
      if (target === "name" || target === "phone" || target === "email" || target === "notes" || target === "interest") record[target] = value
      else if (target === "new") {
        const key = keyForNew(column)
        if (key) record.custom[key] = value
      } else record.custom[target.slice(7)] = value
    })
    if (record.name || record.phone || record.email || record.notes || record.interest || Object.keys(record.custom).length) {
      records.push(record)
      lines.push(rowIndex + 2)
    }
  }
  return { records, lines }
}

export type CheckedRecord =
  | { ok: true; name: string | null; phone: string | null; email: string | null; notes: string; custom: Record<string, string | number | string[]>; dropped: string[] }
  | { ok: false; reason: string }

/**
 * Checks one record the same way adding a customer by hand does. A bad phone or email rejects the row (so a wrong number
 * is never stored), but an answer that does not fit an extra detail is only dropped, and reported.
 */
export function checkRecord(record: ImportRecord, defs: CustomFieldDef[], country: CountryCode | undefined): CheckedRecord {
  const name = record.name.trim().slice(0, 120)
  let phone: string | null = null
  if (record.phone.trim()) {
    const result = checkPhone(record.phone, country)
    if (!result.ok) return { ok: false, reason: `Phone "${record.phone.trim().slice(0, 30)}" is not valid` }
    phone = result.e164
  }
  const email = record.email.trim().toLowerCase()
  if (email && !isEmail(email)) return { ok: false, reason: `Email "${email.slice(0, 40)}" is not valid` }
  if (!name && !phone && !email) return { ok: false, reason: "No name, phone or email" }

  const raw: Record<string, unknown> = {}
  for (const def of defs) {
    const value = record.custom[def.key]
    if (value !== undefined) raw[def.key] = def.type === "NUMBER" ? cleanNumberText(value) : def.type === "MULTI_SELECT" ? value.split(/[,;|]/).map((item) => item.trim()).filter(Boolean) : value
  }
  const custom = parseCustomValues(defs, raw)
  return { ok: true, name: name || null, phone, email: email || null, notes: record.notes.trim().slice(0, 2000), custom: custom.values, dropped: Object.values(custom.errors) }
}

/** Keys that identify a person for spotting repeats inside one file. */
export function contactKeys(phone: string | null, email: string | null) {
  return [...(phone ? [`p:${phone}`] : []), ...(email ? [`e:${email}`] : [])]
}
