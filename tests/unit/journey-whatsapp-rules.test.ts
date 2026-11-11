import { describe, expect, it } from "vitest"
import { blanksToFill, fillTokens, reachable, remainingMinutes, resolveTemplateValues, RESUME_GRACE_MINUTES, resumeAt } from "@/lib/journeys/whatsapp-rules"
import type { TemplateVariable } from "@/lib/whatsapp/templates"

const variables: TemplateVariable[] = [
  { index: 1, label: "First name", example: "Asha", source: "FIRST_NAME" },
  { index: 2, label: "Offer", example: "10% off", source: "NONE" },
  { index: 3, label: "Shop", example: "TechNest", source: "COMPANY" },
]
const context = { name: "Asha Kumar", company: "TechNest" }

describe("filling a template for a lead", () => {
  it("fills the tokens an owner can type", () => {
    expect(fillTokens("Hi {first_name} ({name}) from {company}", context)).toBe("Hi Asha (Asha Kumar) from TechNest")
  })
  it("uses 'there' when the name is unknown", () => {
    expect(fillTokens("Hi {first_name}", { name: null, company: "X" })).toBe("Hi there")
    expect(fillTokens("Hi {name}", { name: "  ", company: "X" })).toBe("Hi there")
  })
  it("fills automatic blanks by themselves and uses what the owner wrote for the rest", () => {
    expect(resolveTemplateValues(variables, { "2": "free laptop bag" }, context)).toEqual({ 1: "Asha", 2: "free laptop bag", 3: "TechNest" })
  })
  it("lets tokens appear inside what the owner wrote", () => {
    expect(resolveTemplateValues(variables, { "2": "a gift for {first_name}" }, context)[2]).toBe("a gift for Asha")
  })
  it("leaves a blank empty when nothing fills it, so sending is refused rather than sending a gap", () => {
    expect(resolveTemplateValues(variables, undefined, context)[2]).toBe("")
  })
  it("lists the blanks the owner still has to fill in", () => {
    expect(blanksToFill(variables, undefined).map((variable) => variable.index)).toEqual([2])
    expect(blanksToFill(variables, { "2": "x" })).toEqual([])
    expect(blanksToFill(variables, { "2": "   " }).map((variable) => variable.index)).toEqual([2])
  })
})

describe("who can enter a journey", () => {
  it("needs the channel the journey uses", () => {
    expect(reachable({ hasEmail: true, hasPhone: false }, { email: true, whatsapp: false })).toBe(true)
    expect(reachable({ hasEmail: false, hasPhone: true }, { email: true, whatsapp: false })).toBe(false)
    expect(reachable({ hasEmail: false, hasPhone: true }, { email: false, whatsapp: true })).toBe(true)
  })
  it("lets anyone in when the journey uses both and they have one", () => {
    expect(reachable({ hasEmail: false, hasPhone: true }, { email: true, whatsapp: true })).toBe(true)
    expect(reachable({ hasEmail: false, hasPhone: false }, { email: true, whatsapp: true })).toBe(false)
  })
  it("lets anyone in when the journey sends nothing", () => {
    expect(reachable({ hasEmail: false, hasPhone: false }, { email: false, whatsapp: false })).toBe(true)
  })
})

describe("holding and resuming", () => {
  const now = new Date("2026-10-25T10:00:00Z")
  it("remembers how long was left", () => {
    expect(remainingMinutes(new Date("2026-10-25T12:30:00Z"), now)).toBe(150)
    expect(remainingMinutes(new Date("2026-10-25T09:00:00Z"), now)).toBe(0)
    expect(remainingMinutes(null, now)).toBe(0)
  })
  it("never restarts at once after a person was in touch", () => {
    expect(resumeAt(0, now).getTime() - now.getTime()).toBe(RESUME_GRACE_MINUTES * 60_000)
    expect(resumeAt(null, now).getTime() - now.getTime()).toBe(RESUME_GRACE_MINUTES * 60_000)
  })
  it("keeps a longer wait that was left", () => {
    expect(resumeAt(150, now).getTime() - now.getTime()).toBe(150 * 60_000)
  })
})
