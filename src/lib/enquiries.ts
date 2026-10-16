import { isEmail } from "@/lib/normalize"
import { cleanNumberText } from "@/lib/lead-import"

export type EnquiryRow = { wantText: string; outcome: "IN_STOCK" | "OUT_OF_STOCK" | "NOT_IN_CATALOGUE"; status: "OPEN" | "CLOSED"; productName: string | null; createdAt: Date }

/**
 * What the buying team needs: one line for each thing people are waiting for, with how many are waiting, most wanted first.
 * Only open requests for things we do not have (out of stock, or not stocked at all). No names or contact details.
 */
export function procurementSummary(rows: EnquiryRow[]) {
  const map = new Map<string, { want: string; outcome: "OUT_OF_STOCK" | "NOT_IN_CATALOGUE"; product: string | null; people: number; firstAsked: Date; lastAsked: Date }>()
  for (const row of rows) {
    if (row.status !== "OPEN" || row.outcome === "IN_STOCK") continue
    const key = `${row.outcome}|${row.wantText.toLowerCase()}`
    const entry = map.get(key) ?? { want: row.wantText, outcome: row.outcome, product: row.productName, people: 0, firstAsked: row.createdAt, lastAsked: row.createdAt }
    entry.people += 1
    if (row.createdAt < entry.firstAsked) entry.firstAsked = row.createdAt
    if (row.createdAt > entry.lastAsked) entry.lastAsked = row.createdAt
    map.set(key, entry)
  }
  return [...map.values()].sort((a, b) => b.people - a.people || a.want.localeCompare(b.want))
}

const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "")
export type EnquiryColumn = "skip" | "name" | "email" | "phone" | "wants" | "product" | "notes"
const HEADINGS: Record<Exclude<EnquiryColumn, "skip">, string[]> = {
  name: ["name", "fullname", "customername", "contactname"],
  email: ["email", "emailid", "emailaddress", "mail"],
  phone: ["phone", "mobile", "mobilenumber", "contact", "contactnumber", "whatsapp"],
  wants: ["wants", "interestedin", "interest", "requirement", "enquiry", "lookingfor", "specification", "specifications", "spec", "request"],
  product: ["product", "productname", "model", "item", "sku"],
  notes: ["notes", "note", "remarks", "comment", "comments"],
}

/** Best guess for each column of an import file from its heading. Each field is used for one column only. */
export function guessEnquiryColumns(headers: string[]): EnquiryColumn[] {
  const used = new Set<string>()
  return headers.map((header) => {
    const key = norm(header)
    for (const target of Object.keys(HEADINGS) as (keyof typeof HEADINGS)[]) {
      if (HEADINGS[target].includes(key) && !used.has(target)) {
        used.add(target)
        return target
      }
    }
    return "skip"
  })
}

export type EnquiryImportRecord = { name: string; email: string; phone: string; wants: string; product: string; notes: string }

export function checkEnquiryRecord(record: EnquiryImportRecord): { ok: true; email: string } | { ok: false; reason: string } {
  const email = record.email.trim().toLowerCase()
  if (!email) return { ok: false, reason: "No email address" }
  if (!isEmail(email)) return { ok: false, reason: `Email "${email.slice(0, 40)}" is not valid` }
  if (!record.wants.trim() && !record.product.trim()) return { ok: false, reason: "Nothing says what they want" }
  return { ok: true, email }
}

export { cleanNumberText }
