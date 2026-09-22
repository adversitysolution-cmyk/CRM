import { describe, expect, it } from "vitest"
import { fallbackScript, generateCallScript, type ScriptLeadContext } from "@/lib/ai-script"

describe("ai-script", () => {
  const firstCallLead: ScriptLeadContext = {
    name: "John Doe",
    email: "john@example.com",
    phone: "+1234567890",
    sourceName: "Website Form",
    sourceType: "WEBHOOK",
    stage: "NEW",
    data: { requirement: "CRM software", budget: 5000 },
    organizationName: "Acme Corp",
    companyType: "SaaS",
    businessDescription: "We sell CRM software for small sales teams",
    recentNotes: [],
  }

  const followUpLead: ScriptLeadContext = {
    ...firstCallLead,
    stage: "FOLLOW_UP",
    recentNotes: ["Customer wants a demo"],
  }

  it("produces a structured fallback script when GEMINI_API_KEY is not configured", async () => {
    delete process.env.GEMINI_API_KEY
    const script = await generateCallScript(firstCallLead)

    expect(script).toContain("## Opening")
    expect(script).toContain("Hi John")
    expect(script).toContain("Acme Corp")
    expect(script).toContain("## Discovery questions")
    expect(script).toContain("## Key talking points")
    expect(script).toContain("## Likely objections & responses")
    expect(script).toContain("## Next step / close")
    expect(script).toContain("GEMINI_API_KEY")
  })

  it("produces a first-call fallback script for a lead with no call history", () => {
    const script = fallbackScript(firstCallLead)
    expect(script).toContain("Hi John, this is [your name] calling from Acme Corp.")
  })

  it("produces a follow-up fallback script for a lead with prior call notes", () => {
    const script = fallbackScript(followUpLead)
    expect(script).toContain("Hi John, this is [your name] from Acme Corp again")
  })

  it("handles null name gracefully in fallback script", () => {
    const script = fallbackScript({ ...firstCallLead, name: null })
    expect(script).toContain("Hi there, this is [your name] calling from Acme Corp.")
  })
})
