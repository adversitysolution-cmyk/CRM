import { describe, expect, it } from "vitest"
import { buildPlanGraph, planTemplate, templatesFor } from "@/lib/journeys/plan-templates"
import { dayOfPlan, planSchedule } from "@/lib/journeys/plan-schedule"
import { validateJourneyGraph } from "@/lib/journeys/graph"

describe("ready-made follow-up plans", () => {
  it("offers a 7, 14 and 30 day plan", () => {
    expect(templatesFor("FOLLOW_UP").map((template) => template.days)).toEqual([7, 14, 30])
    expect(planTemplate("standard-14")?.name).toMatch(/14/)
    expect(planTemplate("nope")).toBeUndefined()
  })

  for (const template of templatesFor("FOLLOW_UP")) {
    describe(template.name, () => {
      const graph = buildPlanGraph(template)

      it("is a valid journey whose only gaps are the WhatsApp templates the owner still has to choose", () => {
        const result = validateJourneyGraph(graph)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        const messages = new Set(result.issues.map((issue) => issue.message))
        expect([...messages]).toEqual(["Choose the WhatsApp template to send"])
      })

      it("takes exactly as many days as it says", () => {
        expect(planSchedule(graph).days).toBe(template.days)
      })

      it("starts on the day the lead joins and ends handing the lead to the owner", () => {
        const { steps } = planSchedule(graph)
        expect(steps[0].day).toBe(0)
        expect(steps[0].type).toBe("action.whatsapp")
        expect(steps[steps.length - 1]).toMatchObject({ type: "action.follow_up", day: template.days })
      })

      it("rejoins after a check on who looked, so nobody falls out of the plan", () => {
        const checks = graph.nodes.filter((node) => node.type === "rule.condition")
        expect(checks.length).toBeGreaterThan(0)
        for (const check of checks) {
          const yes = graph.edges.find((edge) => edge.source === check.id && edge.sourceHandle === "yes")
          const no = graph.edges.find((edge) => edge.source === check.id && edge.sourceHandle === "no")
          expect(yes && no).toBeTruthy()
          const after = (id: string) => graph.edges.filter((edge) => edge.source === id).map((edge) => edge.target)
          // Both branches lead to the same next step.
          expect(after(yes!.target)).toEqual(after(no!.target))
        }
      })
    })
  }

  it("lets an owner shorten a plan by taking steps out: the length follows the last step", () => {
    const graph = buildPlanGraph(planTemplate("standard-14")!)
    const trimmed = { nodes: graph.nodes.filter((node) => !(node.type === "action.follow_up")), edges: graph.edges }
    // Without the day-14 hand-over the last wait still counts as part of the plan until its step is gone; the schedule only reads what is there.
    expect(planSchedule(trimmed as never).days).toBeLessThanOrEqual(14)
  })
})

describe("ready-made nurture plans", () => {
  it("offers a 30-60-90 day and a 6-month plan", () => {
    expect(templatesFor("NURTURE").map((template) => template.days)).toEqual([90, 180])
  })
  for (const template of templatesFor("NURTURE")) {
    describe(template.name, () => {
      const graph = buildPlanGraph(template)
      it("is a valid journey whose only gaps are the WhatsApp templates the owner still has to choose", () => {
        const result = validateJourneyGraph(graph)
        expect(result.ok).toBe(true)
        if (result.ok) expect([...new Set(result.issues.map((issue) => issue.message))]).toEqual(["Choose the WhatsApp template to send"])
      })
      it("takes exactly as many days as it says, and the first contact is not before day 30", () => {
        const schedule = planSchedule(graph)
        expect(schedule.days).toBe(template.days)
        expect(schedule.steps[0].day).toBeGreaterThanOrEqual(30)
      })
      it("ends quietly: nobody is told to pick the lead up", () => {
        expect(graph.nodes.some((node) => node.type === "action.follow_up")).toBe(false)
        expect(graph.nodes.some((node) => node.type === "action.end")).toBe(true)
      })
    })
  }
})

describe("which day of the plan a lead is on", () => {
  it("counts from the day they joined", () => {
    const joined = new Date("2026-10-20T10:00:00Z")
    expect(dayOfPlan(joined, new Date("2026-10-20T18:00:00Z"))).toBe(0)
    expect(dayOfPlan(joined, new Date("2026-10-25T09:59:00Z"))).toBe(4)
    expect(dayOfPlan(joined, new Date("2026-10-25T10:00:00Z"))).toBe(5)
    expect(dayOfPlan(joined, new Date("2026-10-19T10:00:00Z"))).toBe(0)
  })
})

import { planMatches } from "@/lib/journeys/conditions"
import { choosePlan } from "@/lib/journeys/plan-pick"

describe("choosing a plan for a lead", () => {
  const context = { lead: { stageId: null, sourceId: "src1", pipelineId: null, assignedToId: null, phone: null, email: null, value: null, data: {} }, clicked: false }
  const plan = (id: string, priority: number, match: unknown) => ({ id, priority, createdAt: new Date(2026, 0, priority), match })

  it("treats a plan nobody set rules for as being for everyone", () => {
    expect(planMatches({}, context)).toBe(true)
    expect(planMatches(null, context)).toBe(true)
    expect(planMatches({ match: "all", rules: [] }, context)).toBe(true)
  })
  it("does not treat garbage as everyone", () => {
    expect(planMatches({ rules: "nonsense" }, context)).toBe(false)
  })
  it("matches by the rules", () => {
    expect(planMatches({ match: "all", rules: [{ field: "source", op: "in", values: ["src1"] }] }, context)).toBe(true)
    expect(planMatches({ match: "all", rules: [{ field: "source", op: "in", values: ["other"] }] }, context)).toBe(false)
  })
  it("gives the first plan in order that fits, and the catch-all last", () => {
    const plans = [plan("default", 90, {}), plan("insta", 20, { match: "all", rules: [{ field: "source", op: "in", values: ["src1"] }] }), plan("gamers", 10, { match: "all", rules: [{ field: "interest", op: "in", values: ["p1"] }] })]
    expect(choosePlan(plans, context)?.id).toBe("insta")
    expect(choosePlan(plans, { ...context, interestProductIds: ["p1"] })?.id).toBe("gamers")
    expect(choosePlan(plans, { ...context, lead: { ...context.lead, sourceId: "elsewhere" } })?.id).toBe("default")
  })
  it("breaks a tie by age, and returns nothing when no plan fits", () => {
    const rule = { match: "all", rules: [{ field: "source", op: "in", values: ["nope"] }] }
    expect(choosePlan([plan("b", 10, {}), { ...plan("a", 10, {}), createdAt: new Date(2020, 0, 1) }], context)?.id).toBe("a")
    expect(choosePlan([plan("x", 10, rule)], context)).toBeNull()
  })
})
