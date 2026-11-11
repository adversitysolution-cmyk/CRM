import { describe, expect, it } from "vitest"
import { buildSimpleCsv } from "@/lib/export/simple-csv"
import { checkEnquiryRecord, guessEnquiryColumns, procurementSummary, type EnquiryRow } from "@/lib/enquiries"

const row = (patch: Partial<EnquiryRow> = {}): EnquiryRow => ({ wantText: "Laptop: RAM 16 GB", outcome: "OUT_OF_STOCK", status: "OPEN", productName: "MacBook", createdAt: new Date("2026-10-10T08:00:00Z"), ...patch })

describe("procurementSummary", () => {
  it("counts people per thing wanted, most wanted first, and ignores what is in stock or closed", () => {
    const rows = [row(), row({ createdAt: new Date("2026-10-12T08:00:00Z") }), row({ wantText: "Laptop: RAM 32 GB", outcome: "NOT_IN_CATALOGUE", productName: null }), row({ outcome: "IN_STOCK" }), row({ status: "CLOSED" })]
    const summary = procurementSummary(rows)
    expect(summary).toHaveLength(2)
    expect(summary[0]).toMatchObject({ want: "Laptop: RAM 16 GB", people: 2, outcome: "OUT_OF_STOCK" })
    expect(summary[0].firstAsked.toISOString()).toBe("2026-10-10T08:00:00.000Z")
    expect(summary[0].lastAsked.toISOString()).toBe("2026-10-12T08:00:00.000Z")
    expect(summary[1]).toMatchObject({ people: 1, outcome: "NOT_IN_CATALOGUE" })
  })
  it("groups the same request whatever its capitals", () => {
    expect(procurementSummary([row({ wantText: "Laptop: RAM 16 GB" }), row({ wantText: "laptop: ram 16 gb" })])).toHaveLength(1)
  })
})

describe("import helpers", () => {
  it("guesses columns from headings, once each", () => {
    expect(guessEnquiryColumns(["Name", "Email Address", "Mobile", "Interested In", "Model", "Remarks", "Other"])).toEqual(["name", "email", "phone", "wants", "product", "notes", "skip"])
  })
  it("needs a valid email and something they want", () => {
    expect(checkEnquiryRecord({ name: "", email: "Asha@X.com ", phone: "", wants: "16 GB laptop", product: "", notes: "" })).toEqual({ ok: true, email: "asha@x.com" })
    expect(checkEnquiryRecord({ name: "", email: "", phone: "", wants: "x", product: "", notes: "" }).ok).toBe(false)
    expect(checkEnquiryRecord({ name: "", email: "bad", phone: "", wants: "x", product: "", notes: "" }).ok).toBe(false)
    expect(checkEnquiryRecord({ name: "", email: "a@b.co", phone: "", wants: "", product: "", notes: "" }).ok).toBe(false)
  })
})

describe("buildSimpleCsv", () => {
  it("quotes cells and defuses formulas", () => {
    const csv = buildSimpleCsv(["A", "B"], [["=SUM(1)", 'say "hi"'], ["+919876543210", null]])
    expect(csv).toContain('"\'=SUM(1)","say ""hi"""')
    expect(csv).toContain('"+919876543210",""')
  })
})
