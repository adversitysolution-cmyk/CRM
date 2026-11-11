import { displayCustomValue, type CustomFieldDef } from "@/lib/custom-fields"
import { formatDateInZone, formatTimeInZone } from "@/lib/timezone"

export type LeadForExport = {
  id: string
  receivedAt: Date
  name: string | null
  email: string | null
  phone: string | null
  sourceName: string
  sourceType: string
  data: unknown
  customValues?: unknown
}

function asRecord(data: unknown): Record<string, unknown> {
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {}
}

export type ExportColumn = {
  key: string
  header: string
  isExtra: boolean
}

const MAX_EXTRA_COLUMNS = 30

function humanize(key: string): string {
  const words = key.split("_").filter(Boolean)
  if (words.length === 0) return key
  return words
    .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ")
}

/** Fixed columns plus one column per distinct data key, in order of first appearance. */
export function buildExportColumns(leads: LeadForExport[], fields: CustomFieldDef[] = []): ExportColumn[] {
  const fixed: ExportColumn[] = [
    { key: "date", header: "Date", isExtra: false },
    { key: "time", header: "Time", isExtra: false },
    { key: "name", header: "Name", isExtra: false },
    { key: "email", header: "Email", isExtra: false },
    { key: "phone", header: "Phone", isExtra: false },
    { key: "source", header: "Source", isExtra: false },
    { key: "sourceType", header: "Source type", isExtra: false },
  ]

  const extraKeys: string[] = []
  const seen = new Set<string>()
  for (const lead of leads) {
    for (const key of Object.keys(asRecord(lead.data))) {
      if (seen.has(key)) continue
      seen.add(key)
      extraKeys.push(key)
      if (extraKeys.length >= MAX_EXTRA_COLUMNS) break
    }
    if (extraKeys.length >= MAX_EXTRA_COLUMNS) break
  }

  const extra: ExportColumn[] = extraKeys.map((key) => ({
    key,
    header: humanize(key),
    isExtra: true,
  }))

  // The company's own extra details come right after the standard columns.
  const custom: ExportColumn[] = fields.map((field) => ({ key: `cf:${field.key}`, header: field.label, isExtra: false }))

  return [...fixed, ...custom, ...extra, { key: "leadId", header: "Lead ID", isExtra: false }]
}

export function leadRowValues(
  lead: LeadForExport,
  columns: ExportColumn[],
  timeZone: string,
  fields: CustomFieldDef[] = []
): string[] {
  return columns.map((col) => {
    switch (col.key) {
      case "date":
        return formatDateInZone(lead.receivedAt, timeZone)
      case "time":
        return formatTimeInZone(lead.receivedAt, timeZone)
      case "name":
        return lead.name ?? ""
      case "email":
        return lead.email ?? ""
      case "phone":
        return lead.phone ?? ""
      case "source":
        return lead.sourceName
      case "sourceType":
        return lead.sourceType
      case "leadId":
        return lead.id
      default: {
        if (col.key.startsWith("cf:")) {
          const key = col.key.slice(3)
          const field = fields.find((item) => item.key === key)
          return field ? displayCustomValue(field, asRecord(lead.customValues)[key]) : ""
        }
        return col.isExtra ? String(asRecord(lead.data)[col.key] ?? "") : ""
      }
    }
  })
}
