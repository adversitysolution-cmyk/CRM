import { describe, expect, it } from "vitest"
import ExcelJS from "exceljs"
import { buildLeadsWorkbook } from "@/lib/export/xlsx"

describe("buildLeadsWorkbook", () => {
  it("produces the three sheets with the expected header order and daily summary", async () => {
    const leads = [
      {
        id: "lead_1",
        receivedAt: new Date("2026-09-21T10:15:00.000Z"),
        name: "Asha",
        email: "asha@example.com",
        phone: "+919876543210",
        sourceName: "Website",
        sourceType: "WEBHOOK",
        data: { budget: "50-70 lakh", city: "Pune" },
      },
      {
        id: "lead_2",
        receivedAt: new Date("2026-09-20T10:15:00.000Z"),
        name: "Ravi",
        email: "ravi@example.com",
        phone: "+919876500000",
        sourceName: "Website",
        sourceType: "WEBHOOK",
        data: { city: "Mumbai" },
      },
    ]

    const buffer = await buildLeadsWorkbook({
      organization: { name: "Acme", timezone: "Asia/Kolkata" },
      leads,
      filters: { from: "2026-09-01", to: "2026-09-21" },
    })

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer)

    const sheetNames = workbook.worksheets.map((s) => s.name)
    expect(sheetNames).toEqual(["Leads", "Daily summary", "About"])

    const leadsSheet = workbook.getWorksheet("Leads")!
    const headerRow = leadsSheet.getRow(1).values as unknown[]
    const headers = headerRow.slice(1) as string[]
    expect(headers.slice(0, 7)).toEqual([
      "Date",
      "Time",
      "Name",
      "Email",
      "Phone",
      "Source",
      "Source type",
    ])
    expect(headers).toContain("Budget")
    expect(headers).toContain("City")
    expect(headers[headers.length - 1]).toBe("Lead ID")

    const summarySheet = workbook.getWorksheet("Daily summary")!
    expect(summarySheet.rowCount).toBe(4) // header + 2 days + total
    const totalRow = summarySheet.getRow(summarySheet.rowCount).values as unknown[]
    expect(totalRow[2]).toBe(2)
  })
})
