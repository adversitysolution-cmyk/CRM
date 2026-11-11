import { describe, expect, it } from "vitest"
import { validateJourneyGraph, wouldCreateCycle, type JourneyGraph } from "@/lib/journeys/graph"
import { autoLayout } from "@/lib/journeys/layout"

const node = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, config })
const edge = (source: string, target: string, sourceHandle = "default") => ({ id: `${source}-${sourceHandle}-${target}`, source, target, sourceHandle })

const design = { mode: "DRAG_DROP", blocks: [{ id: "b1", type: "button", label: "Book", url: "https://example.com/book" }], simpleText: "", customHtml: "" }
const readyEmail = { senderId: "s1", subject: "Hello", design, clickMode: "main", mainLink: "https://example.com/book", links: ["https://example.com/book"] }
const valid: JourneyGraph = {
  nodes: [node("t", "trigger.leads"), node("e1", "action.email", readyEmail), node("w", "rule.wait_click", { amount: 2, unit: "days" }), node("e2", "action.email", readyEmail), node("f", "action.follow_up"), node("end", "action.end")],
  edges: [edge("t", "e1"), edge("e1", "w"), edge("w", "e2", "clicked"), edge("w", "f", "timeout"), edge("e2", "end"), edge("f", "end")],
} as JourneyGraph

describe("journey graph validation", () => {
  it("accepts a complete branching journey", () => {
    const result = validateJourneyGraph(valid)
    expect(result.ok && result.issues).toEqual([])
  })
  it("flags incomplete emails and untrackable links", () => {
    const incomplete = validateJourneyGraph({ ...valid, nodes: valid.nodes.map((n) => (n.id === "e1" ? { ...n, config: {} } : n)) })
    expect(incomplete.ok && incomplete.issues.filter((i) => i.nodeId === "e1").map((i) => i.message)).toEqual(expect.arrayContaining(["Choose a sender for this email", "Add a subject line", "Design the email content"]))
    const noLink = validateJourneyGraph({ ...valid, nodes: valid.nodes.map((n) => (n.id === "e1" ? { ...n, config: { ...readyEmail, links: [], mainLink: undefined } } : n)) })
    expect(noLink.ok && noLink.issues.some((i) => i.nodeId === "w" && /no link to track/.test(i.message))).toBe(true)
    const noMain = validateJourneyGraph({ ...valid, nodes: valid.nodes.map((n) => (n.id === "e1" ? { ...n, config: { ...readyEmail, mainLink: undefined } } : n)) })
    expect(noMain.ok && noMain.issues.some((i) => i.nodeId === "w" && /Choose which link/.test(i.message))).toBe(true)
    const any = validateJourneyGraph({ ...valid, nodes: valid.nodes.map((n) => (n.id === "e1" ? { ...n, config: { ...readyEmail, clickMode: "any", mainLink: undefined } } : n)) })
    expect(any.ok && any.issues.filter((i) => i.nodeId === "w")).toEqual([])
  })
  it("flags a missing trigger and dangling steps", () => {
    const result = validateJourneyGraph({ nodes: [node("e1", "action.email")], edges: [] })
    expect(result.ok && result.issues.map((i) => i.message)).toEqual(expect.arrayContaining(["Add a trigger to start the journey", "Connect this step to the flow"]))
  })
  it("requires both wait-for-click branches", () => {
    const result = validateJourneyGraph({ ...valid, edges: valid.edges.filter((e) => e.sourceHandle !== "timeout") })
    expect(result.ok && result.issues.some((i) => i.nodeId === "w" && /No click/.test(i.message))).toBe(true)
  })
  it("requires an email before wait-for-click", () => {
    const result = validateJourneyGraph({ nodes: [node("t", "trigger.leads"), node("w", "rule.wait_click", { amount: 1, unit: "days" }), node("a", "action.end"), node("b", "action.end")], edges: [edge("t", "w"), edge("w", "a", "clicked"), edge("w", "b", "timeout")] })
    expect(result.ok && result.issues.some((i) => /after a Send email/.test(i.message))).toBe(true)
  })
  it("rejects loops, unknown or coming-soon types, bad ids and extra keys", () => {
    expect(validateJourneyGraph({ nodes: [node("t", "trigger.leads"), node("a", "rule.wait", { amount: 1, unit: "hours" }), node("b", "rule.wait", { amount: 1, unit: "hours" })], edges: [edge("t", "a"), edge("a", "b"), edge("b", "a")] }).ok).toBe(false)
    expect(validateJourneyGraph({ nodes: [node("t", "action.sms")], edges: [] }).ok).toBe(false)
    expect(validateJourneyGraph({ nodes: [node("<script>", "action.end")], edges: [] }).ok).toBe(false)
    expect(validateJourneyGraph({ nodes: [{ ...node("t", "trigger.leads"), evil: 1 }], edges: [] }).ok).toBe(false)
  })
  it("rejects a second connection from the same output and edges into a trigger", () => {
    expect(validateJourneyGraph({ nodes: [node("t", "trigger.leads"), node("a", "action.end"), node("b", "action.end")], edges: [edge("t", "a"), edge("t", "b")] }).ok).toBe(false)
    expect(validateJourneyGraph({ nodes: [node("t", "trigger.leads"), node("a", "action.email")], edges: [edge("t", "a"), edge("a", "t")] }).ok).toBe(false)
  })
  it("rejects client-supplied junk in email config and too many emails", () => {
    const junk = validateJourneyGraph({ nodes: [node("t", "trigger.leads"), node("e", "action.email", { evil: true })], edges: [edge("t", "e")] })
    expect(junk.ok && junk.issues.some((i) => i.nodeId === "e" && /invalid settings/.test(i.message))).toBe(true)
    const emails = Array.from({ length: 11 }, (_, i) => node(`e${i}`, "action.email"))
    expect(validateJourneyGraph({ nodes: emails, edges: [] }).ok).toBe(false)
  })
  it("rejects invalid wait settings and oversize graphs", () => {
    const bad = validateJourneyGraph({ nodes: [node("t", "trigger.leads"), node("w", "rule.wait", { amount: 0, unit: "days" })], edges: [edge("t", "w")] })
    expect(bad.ok && bad.issues.some((i) => i.nodeId === "w")).toBe(true)
    const many = Array.from({ length: 61 }, (_, i) => node(`n${i}`, "action.end"))
    expect(validateJourneyGraph({ nodes: many, edges: [] }).ok).toBe(false)
  })
  it("detects cycles before connecting and lays nodes out left to right", () => {
    expect(wouldCreateCycle(valid, "end", "e1")).toBe(true)
    expect(wouldCreateCycle(valid, "t", "end")).toBe(false)
    const laid = autoLayout(valid)
    const x = (id: string) => laid.nodes.find((n) => n.id === id)!.position.x
    expect(x("t")).toBeLessThan(x("e1"))
    expect(x("e1")).toBeLessThan(x("w"))
    expect(x("w")).toBeLessThan(x("e2"))
  })
})
