import { describe, expect, it } from "vitest"
import { buildFormEnquiry, fieldsFromQuestions, SOMETHING_ELSE } from "@/lib/form-enquiry"

const catalogue = [{ key: "ram", label: "RAM", kind: "option" as const }, { key: "chip", label: "Chip", kind: "spec" as const }]
const form = [
  { key: "name", label: "Name", type: "TEXT" as const },
  { key: "email", label: "Email", type: "EMAIL" as const },
  { key: "custom_a", label: "ram", type: "SELECT" as const },
  { key: "custom_b", label: "Budget", type: "TEXT" as const },
  { key: "custom_c", label: "Needs delivery", type: "CHECKBOX" as const },
  { key: "consent", label: "Email me", type: "CHECKBOX" as const },
]

describe("buildFormEnquiry", () => {
  it("uses answers to questions named like catalogue options, and keeps the rest as words", () => {
    const result = buildFormEnquiry(form, { name: "Asha", email: "a@b.co", custom_a: "16 GB", custom_b: "under 50k", custom_c: true, consent: true }, catalogue)
    expect(result.selections).toEqual({ ram: "16 GB" })
    expect(result.other).toBe("Budget: under 50k; Needs delivery: Yes")
    expect(result.consent).toBe(true)
  })
  it("does not count contact fields as what they want, and reads consent as false when not ticked", () => {
    const result = buildFormEnquiry(form, { name: "Asha", email: "a@b.co", consent: false }, catalogue)
    expect(result).toEqual({ selections: {}, other: "", consent: false })
  })
  it("never matches a checkbox to a catalogue option", () => {
    const result = buildFormEnquiry([{ key: "x", label: "RAM", type: "CHECKBOX" as const }], { x: true }, catalogue)
    expect(result.selections).toEqual({})
    expect(result.other).toBe("RAM: Yes")
  })
})

describe("fieldsFromQuestions", () => {
  const questions = [{ key: "ram", label: "RAM", kind: "option" as const, values: ["8 GB", "16 GB"] }, { key: "chip", label: "Chip", kind: "spec" as const, values: ["M1"] }]
  let n = 0
  const makeId = () => String(++n).padStart(12, "0")
  it("makes a dropdown per question with the catalogue answers plus Something else", () => {
    const fields = fieldsFromQuestions(questions, makeId, [])
    expect(fields.map((f) => f.label)).toEqual(["RAM", "Chip"])
    expect(fields[0].options).toEqual(["8 GB", "16 GB", SOMETHING_ELSE])
    expect(fields[1].options).toEqual(["M1", SOMETHING_ELSE])
    expect(new Set(fields.map((f) => f.key)).size).toBe(2)
  })
  it("skips questions the form already asks, and caps the choices at 20", () => {
    expect(fieldsFromQuestions(questions, makeId, ["ram"]).map((f) => f.label)).toEqual(["Chip"])
    const many = [{ key: "k", label: "Size", kind: "option" as const, values: Array.from({ length: 40 }, (_, i) => `S${i}`) }]
    expect(fieldsFromQuestions(many, makeId, [])[0].options).toHaveLength(20)
  })
})
