import { requireOrg } from "@/lib/auth"
import { listLeadsForExport } from "@/lib/queries/leads"
import { buildLeadsWorkbook, leadsFileName } from "@/lib/export/xlsx"
import { buildLeadsCsv } from "@/lib/export/csv"
import { listCustomFields } from "@/lib/queries/custom-fields"
import type { LeadHealth } from "@/lib/lead-health"

export async function GET(request: Request) {
  const { organization } = await requireOrg()

  const url = new URL(request.url)
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx"
  const from = url.searchParams.get("from")
  const to = url.searchParams.get("to")
  const source = url.searchParams.get("source")
    const q = url.searchParams.get("q")
    const healthParam = url.searchParams.get("health")
    const health: LeadHealth | null = healthParam === "HOT" || healthParam === "WARM" || healthParam === "COLD" || healthParam === "STALE"
      ? healthParam as LeadHealth
      : null
    const pipeline = url.searchParams.get("pipeline")
    const followUp = url.searchParams.get("followUp") === "1"
    const fields = await listCustomFields(organization.id, "LEAD")
    const customKey = url.searchParams.get("cf")
    const customValue = (url.searchParams.get("cfv") ?? "").trim()
    const customField = customKey && customValue ? fields.find((field) => field.key === customKey) : undefined
    const custom = customField ? { key: customField.key, type: customField.type, value: customValue } : null
    const product = url.searchParams.get("product")
    const filters = { from, to, source, pipeline, health, followUp, q, custom, product }

  const result = await listLeadsForExport({
    organizationId: organization.id,
    timeZone: organization.timezone,
    filters,
  })

  if (result.tooMany) {
    return Response.json(
      {
        ok: false,
        error: "too_many_rows",
        message: "More than 50,000 rows match this filter. Narrow the date range.",
      },
      { status: 422 }
    )
  }

  const fileName = leadsFileName(organization.name, from, to, format)

  if (format === "xlsx") {
    const buffer = await buildLeadsWorkbook({ organization, leads: result.leads, filters, fields })
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    })
  }

  const csv = buildLeadsCsv({ organization, leads: result.leads, fields })
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  })
}
