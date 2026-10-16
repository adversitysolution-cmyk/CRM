import { getOrgOrNull } from "@/lib/auth";
import { getReachStatistics, rate } from "@/lib/queries/reach-statistics";
import { formatInZone } from "@/lib/timezone";

const dangerousCell = /^[=+\-@\t\r]/;
function csvCell(value: string | number) {
  const text = String(value);
  const safe = dangerousCell.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
function csv(rows: (string | number)[][]) {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
function validDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

export async function GET(request: Request) {
  const context = await getOrgOrNull();
  if (!context)
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (
    context.membership.role !== "OWNER" &&
    context.membership.role !== "ADMIN"
  )
    return Response.json({ error: "Forbidden" }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const from = validDate(params.get("from"));
  const to = validDate(params.get("to"));
  if (
    (from && to && from > to) ||
    (params.get("from") && !from) ||
    (params.get("to") && !to)
  )
    return Response.json({ error: "Invalid date range" }, { status: 400 });
  const type = params.get("type");
  if (type !== "campaigns" && type !== "forms")
    return Response.json({ error: "Invalid report type" }, { status: 400 });
  const report = await getReachStatistics(
    context.organization.id,
    context.organization.timezone,
    {
      from,
      to,
      campaignId: params.get("campaign")?.slice(0, 100) || undefined,
      formId: params.get("form")?.slice(0, 100) || undefined,
    },
  );
  const rows: (string | number)[][] =
    type === "campaigns"
      ? [
          [
            "Campaign",
            "Status",
            "Started",
            "Audience",
            "Sent",
            "Delivered",
            "Unique opens",
            "Open rate (%)",
            "Unique clicks",
            "Click rate (%)",
            "Total clicks",
            "Bounced",
            "Failed",
            "Unsubscribed",
          ],
          ...report.campaigns.map((row) => [
            row.name,
            row.status,
            formatInZone(row.startedAt, context.organization.timezone),
            row.recipients,
            row.sent,
            row.delivered,
            row.opens,
            rate(row.opens, row.sent),
            row.clicks,
            rate(row.clicks, row.sent),
            row.totalClicks,
            row.bounced,
            row.failed,
            row.unsubscribed,
          ]),
        ]
      : [
          [
            "Form",
            "Type",
            "Source",
            "Status",
            "Submissions",
            "Confirmed sign-ups",
            "Pending confirmation",
            "Linked leads",
          ],
          ...report.forms.map((row) => [
            row.name,
            row.kind,
            row.sourceName,
            row.status,
            row.submissions,
            row.confirmed,
            row.pending,
            row.linkedLeads,
          ]),
        ];
  return new Response(csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="reach-${type}-${from || "all"}-to-${to || "all"}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
