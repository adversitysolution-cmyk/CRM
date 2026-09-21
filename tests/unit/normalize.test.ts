import { describe, expect, it } from "vitest"
import { normalizePayload } from "@/lib/normalize"

describe("normalizePayload", () => {
  it("extracts a flat name/email/phone lead and lowercases email", () => {
    const [lead] = normalizePayload({
      name: "Asha",
      email: "ASHA@Mail.com",
      phone: "+91 98765-43210",
    })
    expect(lead.name).toBe("Asha")
    expect(lead.email).toBe("asha@mail.com")
    expect(lead.phone).toBe("+919876543210")
    expect(lead.data).toEqual({})
  })

  it("handles the Google Forms answers shape and humanizes the extra field", () => {
    const [lead] = normalizePayload({
      answers: {
        "Full Name": "Ravi",
        "Your Email Address": "r@x.io",
        "Mobile Number": "9876543210",
        "Company Name": "Acme",
      },
    })
    expect(lead.name).toBe("Ravi")
    expect(lead.email).toBe("r@x.io")
    expect(lead.phone).toBe("9876543210")
    expect(lead.data).toEqual({ company_name: "Acme" })
  })

  it("joins first_name and last_name", () => {
    const [lead] = normalizePayload({
      first_name: "Mona",
      last_name: "Shah",
      email: "m@s.com",
    })
    expect(lead.name).toBe("Mona Shah")
  })

  it("parses the Meta field_data shape and sets externalId from id", () => {
    const [lead] = normalizePayload({
      field_data: [
        { name: "full_name", values: ["Li"] },
        { name: "email", values: ["li@x.com"] },
      ],
      id: "555",
    })
    expect(lead.name).toBe("Li")
    expect(lead.externalId).toBe("555")
  })

  it("parses the Google Ads user_column_data shape and maps lead_id to externalId", () => {
    const [lead] = normalizePayload({
      user_column_data: [
        { column_id: "FULL_NAME", string_value: "Priya" },
        { column_id: "EMAIL", string_value: "priya@x.com" },
        { column_id: "PHONE_NUMBER", string_value: "+919876543210" },
      ],
      lead_id: "L1",
    })
    expect(lead.name).toBe("Priya")
    expect(lead.email).toBe("priya@x.com")
    expect(lead.phone).toBe("+919876543210")
    expect(lead.externalId).toBe("L1")
  })

  it("keeps notes-only leads with empty name/email/phone", () => {
    const [lead] = normalizePayload({ notes: "hello" })
    expect(lead.name).toBeNull()
    expect(lead.email).toBeNull()
    expect(lead.phone).toBeNull()
    expect(lead.data).toEqual({ notes: "hello" })
  })

  it("returns an empty array for non-object payloads", () => {
    expect(normalizePayload({})).toEqual([])
    expect(normalizePayload(null)).toEqual([])
    expect(normalizePayload("text")).toEqual([])
    expect(normalizePayload([])).toEqual([])
  })

  it("does not extract an invalid email but keeps it in data", () => {
    const [lead] = normalizePayload({ email: "not-an-email", name: "Zed" })
    expect(lead.email).toBeNull()
    expect(lead.name).toBe("Zed")
    expect(lead.data.email).toBe("not-an-email")
  })

  it("caps arrays at 100 leads per request", () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ name: `Lead ${i}` }))
    const leads = normalizePayload(many)
    expect(leads).toHaveLength(100)
  })

  it("caps each value at 2000 characters", () => {
    const long = "x".repeat(3000)
    const [lead] = normalizePayload({ notes: long })
    expect(lead.data.notes.length).toBe(2000)
  })

  it("caps each lead at 60 fields", () => {
    const fields: Record<string, string> = {}
    for (let i = 0; i < 80; i++) fields[`field_${i}`] = `value_${i}`
    const [lead] = normalizePayload(fields)
    expect(Object.keys(lead.data).length).toBeLessThanOrEqual(60)
  })

  it("excludes company/business/organization-prefixed name-like keys from name detection", () => {
    const [lead] = normalizePayload({ company_name: "Acme Inc", email: "a@b.com" })
    expect(lead.name).toBeNull()
    expect(lead.data.company_name).toBe("Acme Inc")
  })
})
