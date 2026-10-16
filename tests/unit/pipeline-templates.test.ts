import { describe, expect, it } from "vitest"
import { BUILT_IN_TEMPLATES, templateDetailsSchema, templateStagesSchema, TEMPLATE_LIMITS } from "@/lib/pipeline-templates"

const stage = (name: string, kind: "OPEN" | "WON" | "LOST" = "OPEN") => ({ name, color: "#2563EB", kind })

describe("built-in pipeline templates", () => {
  it("are all valid, start with an open stage, and can win and lose a lead", () => {
    expect(BUILT_IN_TEMPLATES.length).toBeGreaterThanOrEqual(5)
    for (const template of BUILT_IN_TEMPLATES) {
      expect(templateStagesSchema.safeParse(template.stages).success, template.name).toBe(true)
      expect(template.stages[0].kind).toBe("OPEN")
      expect(template.stages.some((item) => item.kind === "WON"), `${template.name} has a won stage`).toBe(true)
      expect(template.stages.some((item) => item.kind === "LOST"), `${template.name} has a lost stage`).toBe(true)
    }
  })

  it("have unique ids", () => {
    expect(new Set(BUILT_IN_TEMPLATES.map((template) => template.id)).size).toBe(BUILT_IN_TEMPLATES.length)
  })
})

describe("template stage rules", () => {
  it("rejects too few or too many stages", () => {
    expect(templateStagesSchema.safeParse([stage("Only one")]).success).toBe(false)
    const many = Array.from({ length: TEMPLATE_LIMITS.maxStages + 1 }, (_, index) => stage(`Stage ${index}`))
    expect(templateStagesSchema.safeParse(many).success).toBe(false)
  })

  it("will not let the first stage be a won or lost stage", () => {
    const result = templateStagesSchema.safeParse([stage("Closed", "WON"), stage("Open")])
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues[0].message).toMatch(/first stage/i)
  })

  it("rejects duplicate names regardless of case or spacing", () => {
    const result = templateStagesSchema.safeParse([stage("New"), stage(" new "), stage("Won", "WON")])
    expect(result.success).toBe(false)
  })

  it("rejects a blank stage name and a bad colour", () => {
    expect(templateStagesSchema.safeParse([stage("New"), stage("  ")]).success).toBe(false)
    expect(templateStagesSchema.safeParse([stage("New"), { name: "Next", color: "blue", kind: "OPEN" }]).success).toBe(false)
  })

  it("accepts a normal layout", () => {
    expect(templateStagesSchema.safeParse([stage("New"), stage("Talking"), stage("Won", "WON"), stage("Lost", "LOST")]).success).toBe(true)
  })
})

describe("template details", () => {
  it("needs a name and trims it", () => {
    expect(templateDetailsSchema.safeParse({ name: "A" }).success).toBe(false)
    const ok = templateDetailsSchema.safeParse({ name: "  Weddings  " })
    expect(ok.success && ok.data.name).toBe("Weddings")
    expect(ok.success && ok.data.description).toBe("")
  })
})
