import type { CustomFieldDef } from "@/lib/custom-fields"
import type { LeadForExport } from "@/lib/export/columns"
import { buildExportColumns, leadRowValues } from "@/lib/export/columns"

const BOM = "﻿"
const FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/
const PHONE_PATTERN = /^\+\d+$/

function csvEscapeCell(value: string, isPhoneColumn: boolean): string {
  let v = value
  if (FORMULA_PREFIX_PATTERN.test(v) && !(isPhoneColumn && PHONE_PATTERN.test(v))) {
    v = `'${v}`
  }
  const escaped = v.replace(/"/g, '""')
  return `"${escaped}"`
}

export function buildLeadsCsv({
  organization,
  leads,
  fields = [],
}: {
  organization: { timezone: string }
  leads: LeadForExport[]
  fields?: CustomFieldDef[]
}): string {
  const columns = buildExportColumns(leads, fields)
  const headerRow = columns.map((c) => csvEscapeCell(c.header, false)).join(",")

  const rows = leads.map((lead) => {
    const values = leadRowValues(lead, columns, organization.timezone, fields)
    return columns
      .map((col, i) => csvEscapeCell(values[i], col.key === "phone"))
      .join(",")
  })

  return BOM + [headerRow, ...rows].join("\r\n") + "\r\n"
}
