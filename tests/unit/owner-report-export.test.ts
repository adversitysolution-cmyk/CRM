import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  buildOwnerReportCsv,
  buildOwnerReportWorkbook,
  ownerReportFileName,
} from "@/lib/export/owner-report";
import type { OwnerReport } from "@/lib/queries/owner-reports";

const report = {
  filters: { from: "2026-09-01", to: "2026-09-30" },
  options: {
    pipelines: [],
    sources: [],
    campaigns: [],
    teams: [],
    members: [],
  },
  summary: {
    total: 1,
    open: 1,
    won: 0,
    lost: 0,
    winRate: 0,
    openValue: 800000,
    wonValue: 0,
    quotedValue: 0,
    paymentTotal: 0,
    outstandingValue: 0,
    averageResponseMinutes: 12,
    averageSalesCycleDays: 0,
  },
  trend: [{ date: "2026-09-25", leads: 1, open: 1, won: 0, lost: 0 }],
  stageMetrics: [],
  sourcePerformance: [],
  campaignPerformance: [],
  teamPerformance: [],
  memberPerformance: [],
  attention: {
    noFirstResponse: 0,
    overdueFollowUps: 0,
    stale: 0,
    awaitingQuotationResponse: 0,
    missedMeetings: 0,
    failedAutomations: 0,
    leads: [],
  },
  leads: [
    {
      id: "lead-1",
      receivedAt: "2026-09-25T00:00:00.000Z",
      name: "=SUM(1,1)",
      email: "buyer@example.com",
      phone: "+91",
      sourceName: "Website",
      campaignName: null,
      pipelineName: "Website Development",
      stageName: "Qualified",
      outcome: "Open",
      assigneeName: "Anita",
      value: 800000,
      payments: 0,
    },
  ],
} as OwnerReport;

describe("owner report exports", () => {
  it("protects CSV cells from spreadsheet formula injection", () => {
    const csv = buildOwnerReportCsv(report);
    expect(csv).toContain("'=SUM(1,1)");
    expect(csv).toContain("Estimated value");
  });

  it("creates the complete multi-sheet workbook", async () => {
    const buffer = await buildOwnerReportWorkbook({
      report,
      organizationName: "Acme",
      timezone: "Asia/Kolkata",
      filters: report.filters,
    });
    const workbook = await new ExcelJS.Workbook().xlsx.load(
      buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      ) as ArrayBuffer,
    );
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Summary",
      "Pipeline",
      "Sources",
      "Campaigns",
      "Teams",
      "Members",
      "Attention",
      "Leads",
      "About",
    ]);
    expect(workbook.getWorksheet("Leads")?.getCell("B2").value).toBe(
      "'=SUM(1,1)",
    );
  });

  it("uses a safe, dated file name", () => {
    expect(
      ownerReportFileName("A & B CRM", "2026-09-01", "2026-09-30", "xlsx"),
    ).toBe("owner-report_a-b-crm_2026-09-01_to_2026-09-30.xlsx");
  });
});
