import { describe, expect, it } from "vitest"
import { evaluateCondition, needsClickHistory, ruleProblem, type ConditionContext } from "@/lib/journeys/conditions"
import { triggerMatches } from "@/lib/journeys/trigger-match"
import { validateJourneyGraph } from "@/lib/journeys/graph"

const ctx = (lead: Partial<ConditionContext["lead"]> = {}, clicked = false): ConditionContext => ({
  lead: { stageId: "s1", sourceId: "src1", assignedToId: null, phone: "+911234567890", email: "Ann@Gmail.com", value: 5000, data: { budget: "High", notes: "wants a demo", empty: "  " }, ...lead }, clicked,
})
const rule = (r: Record<string, unknown>, match = "all") => ({ match, rules: [r] })

describe("evaluateCondition", () => {
  it("handles stage and source membership", () => {
    expect(evaluateCondition(rule({ field: "stage", op: "in", values: ["s1", "s2"] }), ctx())).toBe(true)
    expect(evaluateCondition(rule({ field: "stage", op: "not_in", values: ["s1"] }), ctx())).toBe(false)
    expect(evaluateCondition(rule({ field: "stage", op: "not_in", values: ["s1"] }), ctx({ stageId: null }))).toBe(true)
    expect(evaluateCondition(rule({ field: "source", op: "in", values: ["other"] }), ctx())).toBe(false)
  })
  it("handles assignment, phone, email and value", () => {
    expect(evaluateCondition(rule({ field: "assigned", op: "empty" }), ctx())).toBe(true)
    expect(evaluateCondition(rule({ field: "assigned", op: "set" }), ctx({ assignedToId: "u1" }))).toBe(true)
    expect(evaluateCondition(rule({ field: "phone", op: "set" }), ctx({ phone: "  " }))).toBe(false)
    expect(evaluateCondition(rule({ field: "email", op: "contains", text: "@gmail.com" }), ctx())).toBe(true)
    expect(evaluateCondition(rule({ field: "email", op: "not_contains", text: "@gmail.com" }), ctx())).toBe(false)
    expect(evaluateCondition(rule({ field: "value", op: "gt", number: 1000 }), ctx())).toBe(true)
    expect(evaluateCondition(rule({ field: "value", op: "lt", number: 1000 }), ctx())).toBe(false)
    expect(evaluateCondition(rule({ field: "value", op: "gt", number: 1 }), ctx({ value: null }))).toBe(false)
  })
  it("reads form answers safely, including inherited property names", () => {
    expect(evaluateCondition(rule({ field: "data", key: "budget", op: "equals", text: "high" }), ctx())).toBe(true)
    expect(evaluateCondition(rule({ field: "data", key: "notes", op: "contains", text: "demo" }), ctx())).toBe(true)
    expect(evaluateCondition(rule({ field: "data", key: "empty", op: "empty" }), ctx())).toBe(true)
    expect(evaluateCondition(rule({ field: "data", key: "missing", op: "set" }), ctx())).toBe(false)
    expect(evaluateCondition(rule({ field: "data", key: "constructor", op: "set" }), ctx())).toBe(false)
    expect(evaluateCondition(rule({ field: "data", key: "toString", op: "set" }), ctx())).toBe(false)
  })
  it("combines rules with all/any and uses journey click history", () => {
    const two = { match: "all", rules: [{ field: "phone", op: "set" }, { field: "clicked", op: "true" }] }
    expect(evaluateCondition(two, ctx({}, false))).toBe(false)
    expect(evaluateCondition(two, ctx({}, true))).toBe(true)
    expect(evaluateCondition({ ...two, match: "any" }, ctx({}, false))).toBe(true)
    expect(needsClickHistory(two)).toBe(true)
    expect(needsClickHistory(rule({ field: "phone", op: "set" }))).toBe(false)
  })
  it("sends leads down No when the condition is empty or malformed", () => {
    expect(evaluateCondition({ match: "all", rules: [] }, ctx())).toBe(false)
    expect(evaluateCondition({ match: "all", rules: [{ field: "nope" }] }, ctx())).toBe(false)
    expect(evaluateCondition(null, ctx())).toBe(false)
  })
  it("reports incomplete rules", () => {
    expect(ruleProblem({ field: "stage", op: "in", values: [] })).toMatch(/stage/)
    expect(ruleProblem({ field: "data", key: "", op: "equals", text: "x" })).toMatch(/field name/)
    expect(ruleProblem({ field: "data", key: "a", op: "equals", text: "" })).toMatch(/value/)
    expect(ruleProblem({ field: "phone", op: "set" })).toBeNull()
  })
})

describe("triggerMatches", () => {
  const base = { organizationId: "o", leadId: "l" }
  it("new lead: all sources by default, or only chosen sources and pipeline", () => {
    const any = { type: "trigger.new_lead", config: { sourceIds: [] } }
    expect(triggerMatches(any, { ...base, type: "new_lead", sourceId: null, pipelineId: null })).toBe(true)
    const only = { type: "trigger.new_lead", config: { sourceIds: ["a", "b"], pipelineId: "p1" } }
    expect(triggerMatches(only, { ...base, type: "new_lead", sourceId: "a", pipelineId: "p1" })).toBe(true)
    expect(triggerMatches(only, { ...base, type: "new_lead", sourceId: "c", pipelineId: "p1" })).toBe(false)
    expect(triggerMatches(only, { ...base, type: "new_lead", sourceId: null, pipelineId: "p1" })).toBe(false)
    expect(triggerMatches(only, { ...base, type: "new_lead", sourceId: "a", pipelineId: "p2" })).toBe(false)
  })
  it("form: a chosen form or any form; stage: exactly the chosen stage", () => {
    expect(triggerMatches({ type: "trigger.form", config: {} }, { ...base, type: "form", formId: "f9" })).toBe(true)
    expect(triggerMatches({ type: "trigger.form", config: { formId: "f1" } }, { ...base, type: "form", formId: "f9" })).toBe(false)
    expect(triggerMatches({ type: "trigger.stage", config: { stageId: "s1" } }, { ...base, type: "stage", stageId: "s1" })).toBe(true)
    expect(triggerMatches({ type: "trigger.stage", config: {} }, { ...base, type: "stage", stageId: "s1" })).toBe(false)
  })
  it("never matches across trigger types", () => {
    expect(triggerMatches({ type: "trigger.leads", config: {} }, { ...base, type: "new_lead", sourceId: null, pipelineId: null })).toBe(false)
    expect(triggerMatches({ type: "trigger.form", config: {} }, { ...base, type: "stage", stageId: "s" })).toBe(false)
  })
})

describe("graph validation for new steps", () => {
  const n = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, config })
  const email = { senderId: "s", subject: "Hi", clickMode: "main", mainLink: "https://e.com/x", links: ["https://e.com/x"], design: { mode: "HTML", blocks: [], simpleText: "", customHtml: "<p>Hello there</p>" } }
  const edge = (source: string, target: string, sourceHandle = "default") => ({ id: `${source}${sourceHandle}${target}`, source, target, sourceHandle })
  it("requires both If/else branches and complete rules", () => {
    const g = validateJourneyGraph({ nodes: [n("t", "trigger.new_lead"), n("c", "rule.condition", { match: "all", rules: [{ field: "phone", op: "set" }] }), n("a", "action.end")], edges: [edge("t", "c"), edge("c", "a", "yes")] })
    expect(g.ok && g.issues.map((i) => i.message)).toEqual(expect.arrayContaining([expect.stringMatching(/No branch/)]))
    const empty = validateJourneyGraph({ nodes: [n("t", "trigger.new_lead"), n("c", "rule.condition", { match: "all", rules: [] }), n("a", "action.end"), n("b", "action.end")], edges: [edge("t", "c"), edge("c", "a", "yes"), edge("c", "b", "no")] })
    expect(empty.ok && empty.issues.some((i) => /Add at least one rule/.test(i.message))).toBe(true)
  })
  it("requires a stage for the stage trigger and allows only one trigger", () => {
    expect(validateJourneyGraph({ nodes: [n("t", "trigger.stage"), n("a", "action.end")], edges: [edge("t", "a")] })).toMatchObject({ ok: true, issues: [expect.objectContaining({ message: "Choose which stage starts this journey" })] })
    const two = validateJourneyGraph({ nodes: [n("t", "trigger.form"), n("u", "trigger.new_lead")], edges: [] })
    expect(two.ok && two.issues.some((i) => /only one trigger/.test(i.message))).toBe(true)
  })
  it("allows a reply-to-submission email only after a form trigger", () => {
    const on = (trigger: string) => validateJourneyGraph({ nodes: [n("t", trigger), n("e", "action.email", { ...email, purpose: "response" }), n("x", "action.end")], edges: [edge("t", "e"), edge("e", "x")] })
    const ok = on("trigger.form"), bad = on("trigger.new_lead")
    expect(ok.ok && ok.issues).toEqual([])
    expect(bad.ok && bad.issues.some((i) => /starts on a form/.test(i.message))).toBe(true)
  })
})
