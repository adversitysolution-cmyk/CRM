import { requireOrg } from "@/lib/auth"
import { listLeadsForExport } from "@/lib/queries/leads"
import { buildLeadsWorkbook, leadsFileName } from "@/lib/export/xlsx"
import { buildLeadsCsv } from "@/lib/export/csv"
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
    const filters = { from, to, source, pipeline, health, q }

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
    const buffer = await buildLeadsWorkbook({ organization, leads: result.leads, filters })
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    })
  }

  const csv = buildLeadsCsv({ organization, leads: result.leads })
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  })
}
