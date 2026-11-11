import { describe, expect, it } from "vitest"
import { checkPhone, countryForTimeZone } from "@/lib/phone"

describe("checkPhone", () => {
  it("accepts Indian mobiles in the usual ways and stores one format", () => {
    for (const input of ["9876543210", "98765 43210", "09876543210", "+91 98765 43210", "+919876543210", "0091 9876543210"]) {
      expect(checkPhone(input, "IN"), input).toEqual({ ok: true, e164: "+919876543210" })
    }
  })

  it("rejects numbers that are too short, too long or not real", () => {
    for (const input of ["989898787", "98765432101", "12345", "abcdefghij", "0000000000"]) {
      expect(checkPhone(input, "IN").ok, input).toBe(false)
    }
  })

  it("needs a country code when the company's country is unknown", () => {
    expect(checkPhone("9876543210").ok).toBe(false)
    expect(checkPhone("+14155552671")).toEqual({ ok: true, e164: "+14155552671" })
  })

  it("maps time zones to countries", () => {
    expect(countryForTimeZone("Asia/Calcutta")).toBe("IN")
    expect(countryForTimeZone("Mars/Base")).toBeUndefined()
  })
})
