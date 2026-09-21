import { describe, expect, it } from "vitest"
import { buildLeadsCsv } from "@/lib/export/csv"

const baseLead = {
  id: "lead_1",
  receivedAt: new Date("2026-09-21T10:15:00.000Z"),
  name: "Asha Verma",
  email: "asha@example.com",
  phone: "+919876543210",
  sourceName: "Website",
  sourceType: "WEBHOOK",
  data: {},
}

describe("buildLeadsCsv", () => {
  it("starts with a UTF-8 BOM", () => {
    const csv = buildLeadsCsv({ organization: { timezone: "UTC" }, leads: [baseLead] })
    expect(csv.charCodeAt(0)).toBe(0xfeff)
  })

  it("uses CRLF line endings and quotes every field", () => {
    const csv = buildLeadsCsv({ organization: { timezone: "UTC" }, leads: [baseLead] })
    const lines = csv.slice(1).split("\r\n").filter(Boolean)
    expect(lines.length).toBe(2)
    expect(lines[0].startsWith('"Date"')).toBe(true)
    expect(lines[1]).toContain('"Asha Verma"')
  })

  it("prefixes formula-triggering values with a single quote", () => {
    const lead = { ...baseLead, name: "=SUM(A1:A2)" }
    const csv = buildLeadsCsv({ organization: { timezone: "UTC" }, leads: [lead] })
    expect(csv).toContain("\"'=SUM(A1:A2)\"")
  })

  it("does not prefix a phone number matching ^\\+\\d+$ even if it looks like a formula trigger", () => {
    const csv = buildLeadsCsv({ organization: { timezone: "UTC" }, leads: [baseLead] })
    expect(csv).toContain('"+919876543210"')
    expect(csv).not.toContain("\"'+919876543210\"")
  })
})
