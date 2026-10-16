import { describe, expect, it } from "vitest"
import { maskPhone } from "@/lib/mask"

describe("maskPhone", () => {
  it("masks all but the last 2 digits, keeping a leading +", () => {
    expect(maskPhone("+919876543210")).toBe("+••••••••••10")
  })

  it("masks a number with no country-code prefix", () => {
    expect(maskPhone("9876543210")).toBe("••••••••10")
  })

  it("handles a very short number without breaking", () => {
    expect(maskPhone("12")).toBe("••••")
  })

  it("strips formatting characters before masking", () => {
    const masked = maskPhone("+1 (415) 555-0199")
    expect(masked.startsWith("+")).toBe(true)
    expect(masked.endsWith("99")).toBe(true)
    expect(masked).not.toContain("415")
  })
})

import { maskContactValue, maskEmail } from "@/lib/mask"

describe("email and contact masking", () => {
  it("hides most of an email but keeps the domain", () => {
    expect(maskEmail("vinay.pm@fewdot.com")).toMatch(/^v•+@fewdot\.com$/)
    expect(maskEmail("vinay.pm@fewdot.com")).not.toContain("inay")
  })
  it("masks emails and phone numbers found in free-form lead data, and leaves other text alone", () => {
    expect(maskContactValue("a.b@c.io")).not.toContain("a.b")
    expect(maskContactValue("+91 98765 43210")).toMatch(/10$/)
    expect(maskContactValue("+91 98765 43210")).not.toContain("98765")
    expect(maskContactValue("Wedding in March")).toBe("Wedding in March")
  })
})
