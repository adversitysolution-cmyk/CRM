import { describe, expect, it } from "vitest"
import { MAX_WHATSAPP_NODES, nodeTypeDef, validateJourneyGraph, type JourneyGraph } from "@/lib/journeys/graph"

const node = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, config })
const edge = (source: string, target: string, sourceHandle = "default") => ({ id: `${source}-${sourceHandle}-${target}`, source, target, sourceHandle })

const journey = (whatsappConfig: Record<string, unknown>): JourneyGraph => ({
  nodes: [node("t", "trigger.new_lead"), node("w", "action.whatsapp", whatsappConfig), node("wait", "rule.wait", { amount: 2, unit: "days" }), node("end", "action.end")],
  edges: [edge("t", "w"), edge("w", "wait"), edge("wait", "end")],
} as JourneyGraph)

describe("the WhatsApp step in a journey", () => {
  it("can be built now, not only planned", () => {
    expect(nodeTypeDef("action.whatsapp")?.comingSoon).toBeFalsy()
  })
  it("is complete once a template is chosen", () => {
    const result = validateJourneyGraph(journey({ templateId: "tpl_1", values: { "2": "free laptop bag" } }))
    expect(result.ok && result.issues).toEqual([])
  })
  it("asks for a template", () => {
    const result = validateJourneyGraph(journey({}))
    expect(result.ok && result.issues.map((issue) => issue.message)).toContain("Choose the WhatsApp template to send")
  })
  it("refuses settings it does not know, so nothing odd is stored", () => {
    const result = validateJourneyGraph(journey({ templateId: "tpl_1", sendNow: true }))
    expect(result.ok && result.issues.some((issue) => issue.nodeId === "w" && /invalid settings/.test(issue.message))).toBe(true)
  })
  it("only accepts numbered blanks as values", () => {
    const result = validateJourneyGraph(journey({ templateId: "tpl_1", values: { name: "x" } }))
    expect(result.ok && result.issues.some((issue) => issue.nodeId === "w" && /invalid settings/.test(issue.message))).toBe(true)
  })
  it("limits how many WhatsApp steps one journey can have", () => {
    const nodes = [node("t", "trigger.leads"), ...Array.from({ length: MAX_WHATSAPP_NODES + 1 }, (_, i) => node(`w${i}`, "action.whatsapp", { templateId: "t" }))]
    expect(validateJourneyGraph({ nodes, edges: [] }).ok).toBe(false)
  })
})
