import { getOrgOrNull } from "@/lib/auth";
import {
  getOwnerReport,
  type OwnerReportFilters,
} from "@/lib/queries/owner-reports";
import {
  buildOwnerReportCsv,
  buildOwnerReportWorkbook,
  ownerReportFileName,
} from "@/lib/export/owner-report";

function filtersFrom(url: URL): OwnerReportFilters {
  const outcome = url.searchParams.get("outcome");
  return {
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    pipeline: url.searchParams.get("pipeline"),
    source: url.searchParams.get("source"),
    campaign: url.searchParams.get("campaign"),
    team: url.searchParams.get("team"),
    member: url.searchParams.get("member"),
    outcome:
      outcome === "open" || outcome === "won" || outcome === "lost"
        ? outcome
        : null,
    health: (() => {
      const health = url.searchParams.get("health");
      return health === "HOT" || health === "WARM" || health === "COLD" || health === "STALE" ? health : null;
    })(),
  };
}

export async function GET(request: Request) {
  const context = await getOrgOrNull();
  if (!context)
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (context.membership.role !== "OWNER")
    return Response.json({ error: "Owner access required" }, { status: 403 });

  const url = new URL(request.url);
  const filters = filtersFrom(url);
  const report = await getOwnerReport(
    context.organization.id,
    context.organization.timezone,
    filters,
  );
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const fileName = ownerReportFileName(
    context.organization.name,
    filters.from,
    filters.to,
    format,
  );

  if (format === "csv") {
    return new Response(buildOwnerReportCsv(report), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  }

  const workbook = await buildOwnerReportWorkbook({
    report,
    organizationName: context.organization.name,
    timezone: context.organization.timezone,
    filters,
  });
  return new Response(new Uint8Array(workbook), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
