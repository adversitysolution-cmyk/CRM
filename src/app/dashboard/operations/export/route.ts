import { getOrgOrNull } from "@/lib/auth";
import {
  getOperationsReport,
  type OperationsFilters,
} from "@/lib/queries/operations-report";
import { slugify } from "@/lib/export/xlsx";
function filters(url: URL): OperationsFilters {
  return {
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    pipeline: url.searchParams.get("pipeline"),
    team: url.searchParams.get("team"),
    member: url.searchParams.get("member"),
  };
}
function cell(value: unknown) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export async function GET(request: Request) {
  const context = await getOrgOrNull();
  if (!context)
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!(["OWNER", "ADMIN"] as string[]).includes(context.membership.role))
    return Response.json({ error: "Manager access required" }, { status: 403 });
  const selected = filters(new URL(request.url));
  const report = await getOperationsReport(
    context.organization.id,
    context.organization.timezone,
    selected,
  );
  const rows: unknown[][] = [
    [
      "Member",
      "Role",
      "Teams",
      "Open leads",
      "Overdue",
      "Untouched",
      "Calls",
      "Connected",
      "Stage moves",
      "Customers answered",
      "Average reply (min)",
      "Median reply (min)",
      "Answered within target (%)",
      "Times late",
    ],
    ...report.workload.map((row) => [
      row.name,
      row.role,
      row.teams.join(", "),
      row.open,
      row.overdue,
      row.untouched,
      row.calls,
      row.connected,
      row.stageMoves,
      row.responses.answered,
      row.responses.averageMinutes,
      row.responses.medianMinutes,
      row.responses.withinTargetPercent,
      row.responses.late,
    ]),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="operations_${slugify(context.organization.name)}_${selected.from ?? "all"}_to_${selected.to ?? "all"}.csv"`,
    },
  });
}
