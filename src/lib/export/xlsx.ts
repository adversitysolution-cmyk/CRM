import ExcelJS from "exceljs"
import { buildExportColumns, leadRowValues, type LeadForExport } from "@/lib/export/columns"
import { formatDateInZone } from "@/lib/timezone"

export type XlsxFilters = {
  from?: string | null
  to?: string | null
  source?: string | null
  q?: string | null
}

export async function buildLeadsWorkbook({
  organization,
  leads,
  filters,
}: {
  organization: { name: string; timezone: string }
  leads: LeadForExport[]
  filters: XlsxFilters
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = "LeadHub"
  workbook.created = new Date()

  // --- Sheet 1: Leads ---
  const columns = buildExportColumns(leads)
  const leadsSheet = workbook.addWorksheet("Leads", {
    views: [{ state: "frozen", ySplit: 1 }],
  })
  leadsSheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: Math.min(50, Math.max(12, col.header.length + 4)),
  }))

  const headerRow = leadsSheet.getRow(1)
  headerRow.font = { bold: true }
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE5E7EB" },
  }
  leadsSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  }

  const phoneColIndex = columns.findIndex((c) => c.key === "phone") + 1

  for (const lead of leads) {
    const values = leadRowValues(lead, columns, organization.timezone)
    const row = leadsSheet.addRow(values)
    if (phoneColIndex > 0) {
      row.getCell(phoneColIndex).numFmt = "@"
    }
  }

  for (let i = 1; i <= columns.length; i++) {
    let max = columns[i - 1].header.length
    for (const lead of leads) {
      const v = leadRowValues(lead, columns, organization.timezone)[i - 1]
      max = Math.max(max, v.length)
    }
    leadsSheet.getColumn(i).width = Math.min(50, Math.max(12, max + 2))
  }

  // --- Sheet 2: Daily summary ---
  const summarySheet = workbook.addWorksheet("Daily summary")
  summarySheet.columns = [
    { header: "Date", key: "date", width: 16 },
    { header: "Leads", key: "count", width: 12 },
  ]
  summarySheet.getRow(1).font = { bold: true }

  const counts = new Map<string, number>()
  for (const lead of leads) {
    const d = formatDateInZone(lead.receivedAt, organization.timezone)
    counts.set(d, (counts.get(d) ?? 0) + 1)
  }
  const sortedDates = [...counts.keys()].sort((a, b) => (a < b ? 1 : -1))
  for (const date of sortedDates) {
    summarySheet.addRow({ date, count: counts.get(date) })
  }
  const totalRow = summarySheet.addRow({ date: "Total", count: leads.length })
  totalRow.font = { bold: true }

  // --- Sheet 3: About ---
  const aboutSheet = workbook.addWorksheet("About")
  aboutSheet.columns = [
    { header: "Field", key: "field", width: 20 },
    { header: "Value", key: "value", width: 50 },
  ]
  aboutSheet.getRow(1).font = { bold: true }
  aboutSheet.addRow({ field: "Company", value: organization.name })
  aboutSheet.addRow({ field: "Time zone", value: organization.timezone })
  aboutSheet.addRow({ field: "From", value: filters.from ?? "(all)" })
  aboutSheet.addRow({ field: "To", value: filters.to ?? "(all)" })
  aboutSheet.addRow({ field: "Source filter", value: filters.source ?? "(all)" })
  aboutSheet.addRow({ field: "Search filter", value: filters.q ?? "(none)" })
  aboutSheet.addRow({ field: "Rows", value: leads.length })
  aboutSheet.addRow({ field: "Generated at", value: new Date().toISOString() })

  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "company"
}

export function leadsFileName(
  companyName: string,
  from: string | null | undefined,
  to: string | null | undefined,
  extension: "xlsx" | "csv"
): string {
  const slug = slugify(companyName)
  const fromPart = from ?? "all"
  const toPart = to ?? "all"
  return `leads_${slug}_${fromPart}_to_${toPart}.${extension}`
}

export type { LeadForExport }
