import { describe, expect, it } from "vitest"
import { defaultLeadFormDefinition, leadFormDefinitionSchema, visibleFieldKeys, type LeadFormField } from "@/lib/lead-form-definition"
import { validateLeadFormAnswers } from "@/lib/lead-form-submission"

const base = defaultLeadFormDefinition("LEAD_CAPTURE", "Acme")
const field = (key: string, extra: Partial<LeadFormField> = {}): LeadFormField => ({ id: key, key, type: "TEXT", label: key, placeholder: "", required: false, options: [], ...extra })

function withFollowUps() {
  const fields: LeadFormField[] = [
    ...base.fields,
    field("own_home", { type: "SELECT", label: "Do you own a home?", options: ["Yes", "No"] }),
    field("home_value", { label: "Home value", required: true, showWhen: { fieldKey: "own_home", operator: "EQUALS", value: "Yes" } }),
    field("rent", { label: "Monthly rent", required: true, showWhen: { fieldKey: "own_home", operator: "EQUALS", value: "No" } }),
  ]
  return { ...base, fields }
}

describe("follow-up questions", () => {
  const form = withFollowUps()
  it("accepts a valid follow-up setup", () => {
    expect(leadFormDefinitionSchema.safeParse(form).success).toBe(true)
  })
  it("shows nothing extra until an answer is chosen", () => {
    const visible = visibleFieldKeys(form.fields, {})
    expect(visible.has("own_home")).toBe(true)
    expect(visible.has("home_value")).toBe(false)
    expect(visible.has("rent")).toBe(false)
  })
  it("shows the follow-up for the chosen answer only", () => {
    expect(visibleFieldKeys(form.fields, { own_home: "Yes" }).has("home_value")).toBe(true)
    expect(visibleFieldKeys(form.fields, { own_home: "Yes" }).has("rent")).toBe(false)
    expect(visibleFieldKeys(form.fields, { own_home: "No" }).has("rent")).toBe(true)
  })
  it("a hidden required question never blocks the submission, and its answer is dropped", () => {
    const result = validateLeadFormAnswers(form, { name: "A", email: "a@b.co", own_home: "No", rent: "20000", home_value: "999", privacyAccepted: true })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.leadData.rent).toBe("20000")
      expect(result.value.leadData.home_value).toBeUndefined()
    }
  })
  it("a visible required follow-up is still required", () => {
    const result = validateLeadFormAnswers(form, { name: "A", email: "a@b.co", own_home: "Yes", privacyAccepted: true })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.field).toBe("home_value")
  })
  it("rejects a follow-up that depends on a later question or an answer that does not exist", () => {
    const [name, email, phone, ownHome, homeValue, rent] = form.fields
    const early = { ...form, fields: [name, email, phone, homeValue, ownHome, rent] }
    expect(leadFormDefinitionSchema.safeParse(early).success).toBe(false)
    const badValue = withFollowUps()
    badValue.fields[4] = { ...badValue.fields[4], showWhen: { fieldKey: "own_home", operator: "EQUALS", value: "Maybe" } }
    expect(leadFormDefinitionSchema.safeParse(badValue).success).toBe(false)
  })
  it("never lets the email question be conditional", () => {
    const bad = withFollowUps()
    bad.fields[1] = { ...bad.fields[1], showWhen: { fieldKey: "name", operator: "EQUALS", value: "true" } }
    expect(leadFormDefinitionSchema.safeParse(bad).success).toBe(false)
  })
})
