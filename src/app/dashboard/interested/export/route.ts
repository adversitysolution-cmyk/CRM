import ExcelJS from "exceljs"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { enquiryWhere } from "@/lib/queries/enquiries"
import { procurementSummary } from "@/lib/enquiries"
import { buildSimpleCsv } from "@/lib/export/simple-csv"
import { formatDateInZone } from "@/lib/timezone"

const OUTCOME_LABEL = { IN_STOCK: "We had it", OUT_OF_STOCK: "Out of stock", NOT_IN_CATALOGUE: "Not stocked" } as const
const LIMIT = 50_000

/**
 * Two exports of the Interested list. "summary" is for the buying team: what people are waiting for and how many, with no names or
 * contact details. "people" is the full list. Owners and admins only, and it follows the same filters as the page.
 */
export async function GET(request: Request) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return new Response("Not found", { status: 404 })
  const url = new URL(request.url)
  const kind = url.searchParams.get("kind") === "people" ? "people" : "summary"
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx"
  const filters = { outcome: url.searchParams.get("outcome") ?? undefined, status: url.searchParams.get("status") ?? undefined, channel: url.searchParams.get("channel") ?? undefined, q: url.searchParams.get("q")?.trim() || undefined }
  const rows = await prisma.productEnquiry.findMany({ where: enquiryWhere(organization.id, filters), orderBy: { createdAt: "desc" }, take: LIMIT, include: { channel: { select: { name: true } } } })
  const exportFormIds = [...new Set(rows.flatMap((row) => (row.formId ? [row.formId] : [])))]
  const exportFormNames = new Map((exportFormIds.length ? await prisma.leadForm.findMany({ where: { id: { in: exportFormIds }, organizationId: organization.id }, select: { id: true, name: true } }) : []).map((form) => [form.id, form.name]))
  const day = (date: Date) => formatDateInZone(date, organization.timezone)
  const stamp = formatDateInZone(new Date(), organization.timezone)

  const summary = procurementSummary(rows)
  const summaryHeaders = ["What people want", "People waiting", "Why we cannot sell it", "Matching product", "First asked", "Last asked"]
  const summaryRows = summary.map((item) => [item.want, item.people, item.outcome === "OUT_OF_STOCK" ? "Out of stock" : "Not stocked", item.product ?? "", day(item.firstAsked), day(item.lastAsked)])
  const peopleHeaders = ["Date", "Name", "Email", "Phone", "What they want", "Result", "Matching product", "From", "Status", "Agreed to emails", "Notes"]
  const peopleRows = rows.map((row) => [day(row.createdAt), row.name ?? "", row.email ?? "", row.phone ?? "", row.wantText, OUTCOME_LABEL[row.outcome], row.productName ?? "", row.source === "QR" ? (row.channel?.name ?? "QR code") : row.source === "FORM" ? ((row.formId && exportFormNames.get(row.formId)) || "A form") : row.source === "IMPORT" ? "Imported" : "Added by hand", row.status === "OPEN" ? "Open" : "Done", row.consentEmail ? "Yes" : "No", row.notes ?? ""])
  const name = kind === "summary" ? `what-to-buy-${stamp}` : `interested-people-${stamp}`

  if (format === "csv") {
    const csv = kind === "summary" ? buildSimpleCsv(summaryHeaders, summaryRows) : buildSimpleCsv(peopleHeaders, peopleRows)
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" } })
  }
  const workbook = new ExcelJS.Workbook()
  workbook.creator = "LeadHub"
  const sheet = workbook.addWorksheet(kind === "summary" ? "What to buy" : "People", { views: [{ state: "frozen", ySplit: 1 }] })
  const headers = kind === "summary" ? summaryHeaders : peopleHeaders
  sheet.columns = headers.map((header) => ({ header, width: Math.max(14, header.length + 6) }))
  sheet.getRow(1).font = { bold: true }
  for (const row of kind === "summary" ? summaryRows : peopleRows) sheet.addRow(row.map((cell) => (typeof cell === "string" && /^[=+\-@]/.test(cell) && !/^\+\d+$/.test(cell) ? `'${cell}` : cell)))
  const buffer = await workbook.xlsx.writeBuffer()
  return new Response(new Uint8Array(buffer as ArrayBuffer), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } })
}
