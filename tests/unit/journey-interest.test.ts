import { describe, expect, it } from "vitest"
import { countEngagementClicks, MIN_HUMAN_CLICK_MS } from "@/lib/journeys/engagement"
import { countClicks, describePlanMatch, evaluateCondition, ruleProblem, defaultRule, type ConditionContext } from "@/lib/journeys/conditions"
import { INTEREST_LABEL, interestRank, interestReason, linkLabel, raisedInterest, replacesReason, summariseClicks } from "@/lib/journeys/interest-rules"
import { defaultConfig, validateJourneyGraph } from "@/lib/journeys/graph"

const sent = new Date("2026-11-12T10:00:00Z")
const at = (seconds: number) => new Date(sent.getTime() + seconds * 1000)
const ctx = (clickUrls: string[]): ConditionContext => ({ lead: { stageId: null, sourceId: null, assignedToId: null, phone: null, email: null, value: null, data: {} }, clicked: false, clickUrls })

describe("interest level", () => {
  it("only ever goes up", () => {
    expect(raisedInterest(null, "INTERESTED")).toBe("INTERESTED")
    expect(raisedInterest("INTERESTED", "VERY_INTERESTED")).toBe("VERY_INTERESTED")
    expect(raisedInterest("VERY_INTERESTED", "INTERESTED")).toBe("VERY_INTERESTED")
    expect(raisedInterest("VERY_INTERESTED", "VERY_INTERESTED")).toBe("VERY_INTERESTED")
  })
  it("ranks very interested above interested above nothing", () => {
    expect(interestRank("VERY_INTERESTED")).toBeGreaterThan(interestRank("INTERESTED"))
    expect(interestRank("INTERESTED")).toBeGreaterThan(interestRank(null))
  })
  it("keeps the stronger reason when a weaker step runs later", () => {
    expect(replacesReason("VERY_INTERESTED", "INTERESTED")).toBe(false)
    expect(replacesReason("INTERESTED", "VERY_INTERESTED")).toBe(true)
    expect(replacesReason("INTERESTED", "INTERESTED")).toBe(true)
    expect(replacesReason(null, "INTERESTED")).toBe(true)
  })
  it("labels both levels", () => {
    expect(INTEREST_LABEL.VERY_INTERESTED).toBe("Very interested")
    expect(INTEREST_LABEL.INTERESTED).toBe("Interested")
  })
})

describe("click summary and reason", () => {
  const clicks = [
    { url: "https://shop.example.com/offer", at: at(60) },
    { url: "https://shop.example.com/offer", at: at(120) },
    { url: "https://example.com/about", at: at(300) },
  ]
  it("counts, finds the last click and the most clicked link", () => {
    const summary = summariseClicks(clicks)
    expect(summary).toMatchObject({ count: 3, topUrl: "https://shop.example.com/offer", topCount: 2 })
    expect(summary.lastAt).toEqual(at(300))
  })
  it("gives readable link names", () => {
    expect(linkLabel("https://www.shop.example.com/offer/")).toBe("shop.example.com/offer")
    expect(linkLabel("https://example.com/")).toBe("example.com")
    expect(linkLabel("not a url")).toBe("not a url")
  })
  it("explains how we know, in plain words", () => {
    const text = interestReason({ journeyName: "Welcome", summary: summariseClicks(clicks) })
    expect(text).toBe("Clicked links in “Welcome” 3 times, most on shop.example.com/offer (2×)")
    expect(interestReason({ journeyName: "Welcome", summary: summariseClicks([clicks[0]]), note: "Offer a demo" })).toBe("Clicked links in “Welcome” 1 time, on shop.example.com/offer. Offer a demo")
    expect(interestReason({ journeyName: "Welcome", summary: summariseClicks([]) })).toBe("Marked by the journey “Welcome”")
  })
})

describe("counting real clicks", () => {
  it("ignores scanner clicks that arrive within seconds of sending", () => {
    const n = countEngagementClicks({ clickMode: "any", trackedUrl: null, sentAt: sent, clicks: [{ url: "https://a.test", occurredAt: new Date(sent.getTime() + MIN_HUMAN_CLICK_MS - 1) }, { url: "https://a.test", occurredAt: at(11) }, { url: "https://b.test", occurredAt: at(90) }] })
    expect(n).toBe(2)
  })
  it("in main mode counts only the chosen link", () => {
    const n = countEngagementClicks({ clickMode: "main", trackedUrl: "https://shop.test", sentAt: sent, clicks: [{ url: "https://shop.test", occurredAt: at(60) }, { url: "https://other.test", occurredAt: at(70) }, { url: "https://shop.test", occurredAt: at(80) }] })
    expect(n).toBe(2)
  })
  it("counts nothing for a message that was never sent", () => {
    expect(countEngagementClicks({ clickMode: "any", trackedUrl: null, sentAt: null, clicks: [{ url: "https://a.test", occurredAt: at(60) }] })).toBe(0)
  })
})

describe("the clicked-this-many-times rule", () => {
  const rule = (number: number, contains?: string) => ({ match: "all", rules: [{ field: "click_count", op: "gte", number, ...(contains ? { contains } : {}) }] })
  it("is Yes at or above the threshold and No below it", () => {
    const urls = ["https://shop.test/a", "https://shop.test/b"]
    expect(evaluateCondition(rule(2), ctx(urls))).toBe(true)
    expect(evaluateCondition(rule(3), ctx(urls))).toBe(false)
    expect(evaluateCondition(rule(1), ctx([]))).toBe(false)
  })
  it("can count only links containing some text", () => {
    const urls = ["https://shop.test/a", "https://news.test/x", "https://shop.test/b"]
    expect(evaluateCondition(rule(2, "shop.test"), ctx(urls))).toBe(true)
    expect(evaluateCondition(rule(2, "news.test"), ctx(urls))).toBe(false)
    expect(countClicks(urls, "SHOP.TEST")).toBe(2)
    expect(countClicks(urls)).toBe(3)
  })
  it("rejects a threshold below 1, and has a sensible default", () => {
    expect(evaluateCondition(rule(0), ctx(["https://a.test"]))).toBe(false)
    expect(defaultRule("click_count")).toEqual({ field: "click_count", op: "gte", number: 2 })
    expect(ruleProblem(defaultRule("click_count"))).toBeNull()
  })
  it("reads clearly in a plan summary", () => {
    expect(describePlanMatch(rule(3, "shop.test"))).toBe("Clicked links containing “shop.test” 3 or more times")
  })
})

describe("journey graph with the new steps", () => {
  const node = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, config })
  const edge = (id: string, source: string, target: string, sourceHandle: string) => ({ id, source, target, sourceHandle })
  const graph = (waitConfig: Record<string, unknown>, markConfig: Record<string, unknown>) => ({
    nodes: [node("t", "trigger.leads"), node("e", "action.email", { senderId: "s", subject: "Hi", clickMode: "any", links: ["https://a.test"], design: { mode: "CUSTOM_HTML", blocks: [], simpleText: "", customHtml: "<a href='https://a.test'>x</a>" } }), node("w", "rule.wait_click", waitConfig), node("m", "action.mark_interest", markConfig), node("end", "action.end"), node("end2", "action.end")],
    edges: [edge("1", "t", "e", "default"), edge("2", "e", "w", "default"), edge("3", "w", "m", "clicked"), edge("4", "w", "end2", "timeout"), edge("5", "m", "end", "default")],
  })
  it("accepts a click threshold and the mark-interested step", () => {
    const result = validateJourneyGraph(graph({ amount: 3, unit: "days", minClicks: 2 }, { level: "VERY_INTERESTED", push: true, note: "Offer a demo" }))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.issues.filter((issue) => issue.nodeId === "m" || issue.nodeId === "w")).toEqual([])
  })
  it("rejects bad settings", () => {
    const bad = validateJourneyGraph(graph({ amount: 3, unit: "days", minClicks: 0 }, { level: "SUPER" }))
    expect(bad.ok && bad.issues.filter((issue) => issue.message === "This step has invalid settings" && (issue.nodeId === "w" || issue.nodeId === "m")).map((issue) => issue.nodeId).sort()).toEqual(["m", "w"])
  })
  it("defaults the new step to Very interested and push on", () => {
    expect(defaultConfig("action.mark_interest")).toEqual({ level: "VERY_INTERESTED", push: true })
  })
})
