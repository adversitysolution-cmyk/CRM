import ExcelJS from "exceljs";
import type {
  OwnerReport,
  OwnerReportFilters,
} from "@/lib/queries/owner-reports";
import { slugify } from "@/lib/export/xlsx";

function safeCell(value: unknown) {
  if (typeof value !== "string") return value;
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

function csvCell(value: unknown) {
  const text = String(safeCell(value ?? ""));
  return `"${text.replaceAll('"', '""')}"`;
}

export function buildOwnerReportCsv(report: OwnerReport) {
  const headers = [
    "Received",
    "Lead",
    "Email",
    "Phone",
    "Source",
    "Campaign",
    "Pipeline",
    "Stage",
    "Outcome",
    "Owner",
    "Estimated value",
    "Payments received",
  ];
  const rows = report.leads.map((lead) => [
    lead.receivedAt,
    lead.name,
    lead.email,
    lead.phone,
    lead.sourceName,
    lead.campaignName,
    lead.pipelineName,
    lead.stageName,
    lead.outcome,
    lead.assigneeName,
    lead.value,
    lead.payments,
  ]);
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

const headerFill: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF171717" },
};

function addSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  headers: string[],
  rows: unknown[][],
  currencyColumns: number[] = [],
) {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.addRow(headers);
  for (const row of rows) sheet.addRow(row.map(safeCell));
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = headerFill;
  header.height = 24;
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: headers.length },
  };
  headers.forEach((title, index) => {
    const column = sheet.getColumn(index + 1);
    const longest = rows.reduce(
      (length, row) => Math.max(length, String(row[index] ?? "").length),
      title.length,
    );
    column.width = Math.min(42, Math.max(12, longest + 2));
  });
  currencyColumns.forEach((index) => {
    sheet.getColumn(index).numFmt = "₹#,##0.00";
  });
  return sheet;
}

export async function buildOwnerReportWorkbook({
  report,
  organizationName,
  timezone,
  filters,
}: {
  report: OwnerReport;
  organizationName: string;
  timezone: string;
  filters: OwnerReportFilters;
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "LeadHub";
  workbook.created = new Date();
  const s = report.summary;
  addSheet(
    workbook,
    "Summary",
    ["Metric", "Value"],
    [
      ["Leads received", s.total],
      ["Open", s.open],
      ["Won", s.won],
      ["Lost", s.lost],
      ["Win rate (%)", s.winRate],
      ["Open pipeline value", s.openValue],
      ["Won value", s.wonValue],
      ["Quoted value", s.quotedValue],
      ["Payments received", s.paymentTotal],
      ["Outstanding won value", s.outstandingValue],
      ["Average first response (minutes)", s.averageResponseMinutes],
      ["Average sales cycle (days)", s.averageSalesCycleDays],
    ],
    [2],
  );
  addSheet(
    workbook,
    "Pipeline",
    [
      "Pipeline",
      "Stage",
      "Current leads",
      "Current value",
      "Entered",
      "Progressed",
      "Progression %",
      "Average days",
    ],
    report.stageMetrics.map((row) => [
      row.pipelineName,
      row.name,
      row.currentLeads,
      row.currentValue,
      row.entered,
      row.progressed,
      row.progressionRate,
      row.averageDays,
    ]),
    [4],
  );
  addSheet(
    workbook,
    "Sources",
    [
      "Source",
      "Leads",
      "Open",
      "Won",
      "Lost",
      "Win rate %",
      "Open value",
      "Won value",
      "Avg response minutes",
    ],
    report.sourcePerformance.map((row) => [
      row.name,
      row.leads,
      row.open,
      row.won,
      row.lost,
      row.winRate,
      row.openValue,
      row.wonValue,
      row.averageResponseMinutes,
    ]),
    [7, 8],
  );
  addSheet(
    workbook,
    "Campaigns",
    [
      "Campaign",
      "Leads",
      "Open",
      "Won",
      "Lost",
      "Win rate %",
      "Open value",
      "Won value",
    ],
    report.campaignPerformance.map((row) => [
      row.name,
      row.leads,
      row.open,
      row.won,
      row.lost,
      row.winRate,
      row.openValue,
      row.wonValue,
    ]),
    [7, 8],
  );
  addSheet(
    workbook,
    "Teams",
    [
      "Team",
      "Members",
      "Assigned",
      "Open",
      "Converted in period",
      "Converted value",
    ],
    report.teamPerformance.map((row) => [
      row.name,
      row.members,
      row.assigned,
      row.open,
      row.achievedWon,
      row.achievedWonValue,
    ]),
    [6],
  );
  addSheet(
    workbook,
    "Members",
    [
      "Member",
      "Role",
      "Title",
      "Teams",
      "Active",
      "Assigned",
      "Open",
      "Open value",
      "Calls",
      "Connected",
      "Connection %",
      "Stage moves",
      "Converted",
      "Converted value",
    ],
    report.memberPerformance.map((row) => [
      row.name,
      row.role,
      row.title,
      row.teamNames.join(", "),
      row.active ? "Yes" : "No",
      row.assigned,
      row.open,
      row.openValue,
      row.calls,
      row.connected,
      row.connectionRate,
      row.stageMoves,
      row.wonMoves,
      row.wonValue,
    ]),
    [8, 14],
  );
  addSheet(
    workbook,
    "Attention",
    ["Lead", "Pipeline", "Stage", "Owner", "Last activity", "Reasons"],
    report.attention.leads.map((row) => [
      row.name,
      row.pipelineName,
      row.stageName,
      row.assigneeName,
      row.lastActivityAt,
      row.reasons.join(", "),
    ]),
  );
  addSheet(
    workbook,
    "Leads",
    [
      "Received",
      "Lead",
      "Email",
      "Phone",
      "Source",
      "Campaign",
      "Pipeline",
      "Stage",
      "Outcome",
      "Owner",
      "Estimated value",
      "Payments",
    ],
    report.leads.map((row) => [
      row.receivedAt,
      row.name,
      row.email,
      row.phone,
      row.sourceName,
      row.campaignName,
      row.pipelineName,
      row.stageName,
      row.outcome,
      row.assigneeName,
      row.value,
      row.payments,
    ]),
    [11, 12],
  );
  addSheet(
    workbook,
    "About",
    ["Field", "Value"],
    [
      ["Workspace", organizationName],
      ["Timezone", timezone],
      ["From", filters.from ?? "All"],
      ["To", filters.to ?? "All"],
      ["Pipeline", filters.pipeline ?? "All"],
      ["Source", filters.source ?? "All"],
      ["Campaign", filters.campaign ?? "All"],
      ["Team", filters.team ?? "All"],
      ["Member", filters.member ?? "All"],
      ["Outcome", filters.outcome ?? "All"],
      [
        "Cohort definition",
        "Leads received in the selected date range; current outcomes and values",
      ],
      ["Generated at", new Date().toISOString()],
    ],
  );
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function ownerReportFileName(
  companyName: string,
  from: string | null | undefined,
  to: string | null | undefined,
  extension: "xlsx" | "csv",
) {
  return `owner-report_${slugify(companyName)}_${from ?? "all"}_to_${to ?? "all"}.${extension}`;
}
