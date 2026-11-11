import { z } from "zod"
import { designSchema } from "@/lib/campaign-design"
import { emailHasContent } from "@/lib/journeys/email-links"
import { conditionConfigSchema, ruleProblem } from "@/lib/journeys/conditions"

/**
 * The journey graph is plain JSON shared by the canvas builder (client) and
 * the save action (server, which never trusts what the client sends). Node
 * types are strings resolved through NODE_TYPES, so adding a channel or step
 * later means adding an entry here, not a database migration.
 */

export const MAX_NODES = 60
export const MAX_EDGES = 120
export const MAX_GRAPH_BYTES = 2_000_000
export const MAX_EMAIL_NODES = 10
export const MAX_WHATSAPP_NODES = 10
export const MAX_EMAIL_DESIGN_BYTES = 60_000
export const MAX_WAIT_MINUTES = 90 * 24 * 60

export type NodeCategory = "trigger" | "action" | "rule"
export type OutputHandle = "default" | "clicked" | "timeout" | "yes" | "no"

export type NodeTypeDef = {
  type: string
  category: NodeCategory
  label: string
  description: string
  /** Outgoing branches. Empty = terminal node. */
  outputs: OutputHandle[]
  /** Not yet buildable — shown greyed out in the palette. */
  comingSoon?: boolean
}

export const NODE_TYPES: NodeTypeDef[] = [
  { type: "trigger.leads", category: "trigger", label: "Start with selected leads", description: "You choose the leads (or filter by source and stage) when you launch the journey.", outputs: ["default"] },
  { type: "trigger.new_lead", category: "trigger", label: "New lead arrives", description: "Starts automatically for every new lead, optionally only from chosen sources or a pipeline.", outputs: ["default"] },
  { type: "trigger.form", category: "trigger", label: "Form submitted", description: "Starts automatically when someone submits one of your forms.", outputs: ["default"] },
  { type: "trigger.stage", category: "trigger", label: "Lead enters a stage", description: "Starts automatically when a lead moves into a pipeline stage.", outputs: ["default"] },
  { type: "action.email", category: "action", label: "Send email", description: "Send an email to the lead.", outputs: ["default"] },
  { type: "action.follow_up", category: "action", label: "Needs follow-up", description: "Notify the owner and flag the lead for a telecaller. The stage never changes.", outputs: ["default"] },
  { type: "action.call_task", category: "action", label: "Call task", description: "Give the lead's owner a call to make by a set time. It appears on their Today list and they are notified.", outputs: ["default"] },
  { type: "action.mark_interest", category: "action", label: "Mark as interested", description: "Flag the lead as Interested or Very interested, with the reason, and move them up the telecaller's list. A lead with no telecaller is given to whoever has the fewest open leads.", outputs: ["default"] },
  { type: "action.end", category: "action", label: "End journey", description: "The lead leaves the journey here.", outputs: [] },
  { type: "action.whatsapp", category: "action", label: "Send WhatsApp", description: "Send an approved WhatsApp template to the lead. Waits for your opening hours first.", outputs: ["default"] },
  { type: "action.sms", category: "action", label: "Send SMS", description: "Send a text message.", outputs: ["default"], comingSoon: true },
  { type: "rule.wait", category: "rule", label: "Wait", description: "Pause for a set time before the next step.", outputs: ["default"] },
  { type: "rule.wait_click", category: "rule", label: "Wait for click", description: "Wait for the lead to click the previous email. Set how many clicks count (for example 2). Branches into Clicked and No click.", outputs: ["clicked", "timeout"] },
  { type: "rule.condition", category: "rule", label: "If / else", description: "Branch on lead data such as stage, source or form answers. Leads go down Yes or No.", outputs: ["yes", "no"] },
]

export const nodeTypeDef = (type: string) => NODE_TYPES.find((def) => def.type === type)
export const buildableTypes = NODE_TYPES.filter((def) => !def.comingSoon).map((def) => def.type)

const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/)
export type Duration = { amount: number; unit: "minutes" | "hours" | "days" }
export const durationMinutes = (value: Duration) =>
  value.amount * (value.unit === "days" ? 1440 : value.unit === "hours" ? 60 : 1)
const durationSchema = z.object({
  amount: z.number().int().min(1).max(MAX_WAIT_MINUTES),
  unit: z.enum(["minutes", "hours", "days"]),
}).strict().refine((value) => durationMinutes(value) <= MAX_WAIT_MINUTES, "Waits can be at most 90 days")

const waitClickSchema = z.object({
  amount: z.number().int().min(1).max(MAX_WAIT_MINUTES),
  unit: z.enum(["minutes", "hours", "days"]),
  /** How many real clicks end the wait. Left out means one. */
  minClicks: z.number().int().min(1).max(20).optional(),
}).strict().refine((value) => durationMinutes(value) <= MAX_WAIT_MINUTES, "Waits can be at most 90 days")

const trimmed = (max: number) => z.string().trim().max(max)
const refId = z.string().min(1).max(64)

export const emailConfigSchema = z.object({
  senderId: z.string().max(64).optional(),
  subject: trimmed(200).optional(),
  previewText: trimmed(150).optional(),
  design: designSchema.refine((value) => JSON.stringify(value).length <= MAX_EMAIL_DESIGN_BYTES, "This email is too large").optional(),
  /** "main": only the chosen link counts as engagement. "any": every link counts. Unsubscribe never counts. */
  clickMode: z.enum(["main", "any"]).optional(),
  mainLink: z.string().max(2048).optional(),
  /** Links found in the email; recomputed by the server on every save. */
  links: z.array(z.string().max(2048)).max(50).optional(),
  /** "response": a reply to the lead's own form submission (e.g. a thank-you). Only for journeys that start on a form. */
  purpose: z.enum(["marketing", "response"]).optional(),
  /** Server-compiled, sanitised output. Never trusted from the client. */
  html: z.string().max(150_000).optional(),
  text: z.string().max(60_000).optional(),
}).strict()
export type EmailConfig = z.infer<typeof emailConfigSchema>

export const configSchemas = {
  "trigger.leads": z.object({}).strict(),
  "trigger.new_lead": z.object({ sourceIds: z.array(refId).max(50).optional(), pipelineId: refId.optional() }).strict(),
  "trigger.form": z.object({ formId: refId.optional() }).strict(),
  "trigger.stage": z.object({ stageId: refId.optional() }).strict(),
  "rule.condition": conditionConfigSchema,
  "action.email": emailConfigSchema,
  "action.follow_up": z.object({ note: trimmed(500).optional() }).strict(),
  /** An approved template, plus what to put in the blanks that nothing fills by itself. Tokens such as {first_name} are allowed in the text. */
  "action.whatsapp": z.object({ templateId: refId.optional(), values: z.record(z.string().regex(/^\d{1,2}$/), trimmed(200)).optional() }).strict(),
  /** A job for the lead's owner: what to do, and within how many opening hours. */
  "action.call_task": z.object({ note: trimmed(300).optional(), dueInHours: z.number().int().min(1).max(720).optional() }).strict(),
  /** Marks the lead as keen, with the reason. "push" hands it to a telecaller: a free one if it has no owner, otherwise its owner is told. */
  "action.mark_interest": z.object({ level: z.enum(["INTERESTED", "VERY_INTERESTED"]).optional(), push: z.boolean().optional(), note: trimmed(300).optional() }).strict(),
  "action.end": z.object({}).strict(),
  "rule.wait": durationSchema,
  "rule.wait_click": waitClickSchema,
} as const satisfies Record<string, z.ZodTypeAny>

export const defaultConfig = (type: string): Record<string, unknown> => {
  if (type === "rule.wait") return { amount: 2, unit: "days" }
  if (type === "rule.wait_click") return { amount: 3, unit: "days" }
  if (type === "action.email") return { clickMode: "main" }
  if (type === "action.call_task") return { dueInHours: 4 }
  if (type === "action.mark_interest") return { level: "VERY_INTERESTED", push: true }
  if (type === "trigger.new_lead") return { sourceIds: [] }
  if (type === "rule.condition") return { match: "all", rules: [] }
  return {}
}

const nodeSchema = z.object({
  id: idSchema,
  type: z.enum(buildableTypes as [string, ...string[]]),
  position: z.object({ x: z.number().finite().min(-100_000).max(100_000), y: z.number().finite().min(-100_000).max(100_000) }),
  config: z.record(z.string(), z.unknown()).default({}),
}).strict()
const edgeSchema = z.object({
  id: idSchema,
  source: idSchema,
  target: idSchema,
  sourceHandle: z.enum(["default", "clicked", "timeout", "yes", "no"]),
}).strict()

export const graphSchema = z.object({
  nodes: z.array(nodeSchema).max(MAX_NODES)
    .refine((nodes) => nodes.filter((node) => node.type === "action.email").length <= MAX_EMAIL_NODES, `A journey can have up to ${MAX_EMAIL_NODES} emails`)
    .refine((nodes) => nodes.filter((node) => node.type === "action.whatsapp").length <= MAX_WHATSAPP_NODES, `A journey can have up to ${MAX_WHATSAPP_NODES} WhatsApp messages`),
  edges: z.array(edgeSchema).max(MAX_EDGES),
}).strict()

export type JourneyNode = z.infer<typeof nodeSchema>
export type JourneyEdge = z.infer<typeof edgeSchema>
export type JourneyGraph = z.infer<typeof graphSchema>
export const emptyGraph: JourneyGraph = { nodes: [], edges: [] }

/** Reads whatever is stored in draftGraph; anything malformed becomes empty. */
export function parseStoredGraph(value: unknown): JourneyGraph {
  const result = graphSchema.safeParse(value)
  return result.success ? result.data : emptyGraph
}

export type GraphIssue = { nodeId?: string; message: string }

function hasCycle(graph: JourneyGraph) {
  const next = new Map<string, string[]>()
  for (const edge of graph.edges) next.set(edge.source, [...(next.get(edge.source) ?? []), edge.target])
  const state = new Map<string, 1 | 2>()
  const visit = (id: string): boolean => {
    if (state.get(id) === 2) return false
    if (state.get(id) === 1) return true
    state.set(id, 1)
    for (const target of next.get(id) ?? []) if (visit(target)) return true
    state.set(id, 2)
    return false
  }
  return graph.nodes.some((node) => visit(node.id))
}

/** True when connecting source → target would create a loop. */
export function wouldCreateCycle(graph: JourneyGraph, source: string, target: string) {
  if (source === target) return true
  return hasCycle({ ...graph, edges: [...graph.edges, { id: "__probe", source, target, sourceHandle: "default" }] })
}

/**
 * Structural checks only (shape, wiring, per-node config). Whether emails have
 * content or the audience is chosen is checked when the journey is activated.
 */
export function validateJourneyGraph(input: unknown): { ok: true; graph: JourneyGraph; issues: GraphIssue[] } | { ok: false; issues: GraphIssue[] } {
  const parsed = graphSchema.safeParse(input)
  if (!parsed.success) return { ok: false, issues: [{ message: "The journey design is not valid" }] }
  const graph = parsed.data
  const issues: GraphIssue[] = []
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  if (byId.size !== graph.nodes.length) return { ok: false, issues: [{ message: "Duplicate step ids" }] }
  if (new Set(graph.edges.map((edge) => edge.id)).size !== graph.edges.length) return { ok: false, issues: [{ message: "Duplicate connection ids" }] }

  for (const node of graph.nodes) {
    const schema = configSchemas[node.type as keyof typeof configSchemas]
    if (!schema.safeParse(node.config).success) issues.push({ nodeId: node.id, message: "This step has invalid settings" })
  }
  const outgoing = new Map<string, JourneyEdge[]>()
  const incoming = new Map<string, number>()
  for (const edge of graph.edges) {
    const source = byId.get(edge.source), target = byId.get(edge.target)
    if (!source || !target) return { ok: false, issues: [{ message: "A connection points to a missing step" }] }
    if (!nodeTypeDef(source.type)?.outputs.includes(edge.sourceHandle)) return { ok: false, issues: [{ message: "A connection starts from an invalid output" }] }
    if (nodeTypeDef(target.type)?.category === "trigger") return { ok: false, issues: [{ message: "Nothing can lead into a trigger" }] }
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge])
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1)
  }
  for (const [id, edges] of outgoing) {
    const handles = edges.map((edge) => edge.sourceHandle)
    if (new Set(handles).size !== handles.length) return { ok: false, issues: [{ nodeId: id, message: "Each output can connect to one step only" }] }
  }
  if (hasCycle(graph)) return { ok: false, issues: [{ message: "A journey cannot loop back on itself" }] }

  const triggers = graph.nodes.filter((node) => nodeTypeDef(node.type)?.category === "trigger")
  if (!triggers.length) issues.push({ message: "Add a trigger to start the journey" })
  if (triggers.length > 1) issues.push({ message: "A journey can have only one trigger" })

  for (const node of graph.nodes) {
    const def = nodeTypeDef(node.type)!
    if (def.category !== "trigger" && !incoming.get(node.id)) issues.push({ nodeId: node.id, message: "Connect this step to the flow" })
    const connected = new Set((outgoing.get(node.id) ?? []).map((edge) => edge.sourceHandle))
    for (const handle of def.outputs) {
      if (!connected.has(handle)) {
        const where = def.outputs.length > 1 ? ({ clicked: "the Clicked branch", timeout: "the No click branch", yes: "the Yes branch", no: "the No branch" } as Record<string, string>)[handle] : "this step"
        issues.push({ nodeId: node.id, message: `Connect ${where} to a next step or an End step` })
      }
    }
  }
  for (const node of graph.nodes) {
    if (node.type === "trigger.stage" && !(node.config as { stageId?: string }).stageId) issues.push({ nodeId: node.id, message: "Choose which stage starts this journey" })
    if (node.type === "action.whatsapp" && !(node.config as { templateId?: string }).templateId) issues.push({ nodeId: node.id, message: "Choose the WhatsApp template to send" })
    if (node.type === "rule.condition") {
      const parsed = conditionConfigSchema.safeParse(node.config)
      if (parsed.success) {
        if (!parsed.data.rules.length) issues.push({ nodeId: node.id, message: "Add at least one rule" })
        for (const rule of parsed.data.rules) { const problem = ruleProblem(rule); if (problem) { issues.push({ nodeId: node.id, message: problem }); break } }
      }
    }
  }
  const startsOnForm = triggers.some((node) => node.type === "trigger.form")
  for (const node of graph.nodes) {
    if (node.type !== "action.email") continue
    const email = emailConfigSchema.safeParse(node.config)
    if (!email.success) continue
    if (!email.data.senderId) issues.push({ nodeId: node.id, message: "Choose a sender for this email" })
    if (!email.data.subject) issues.push({ nodeId: node.id, message: "Add a subject line" })
    if (!emailHasContent(email.data.design)) issues.push({ nodeId: node.id, message: "Design the email content" })
    if (email.data.purpose === "response" && !startsOnForm) issues.push({ nodeId: node.id, message: "A reply to a form submission can only be used when the journey starts on a form" })
  }
  // wait_click needs an email upstream to watch.
  const parents = new Map<string, string[]>()
  for (const edge of graph.edges) parents.set(edge.target, [...(parents.get(edge.target) ?? []), edge.source])
  const hasEmailUpstream = (id: string, seen = new Set<string>()): boolean => {
    for (const parent of parents.get(id) ?? []) {
      if (seen.has(parent)) continue
      seen.add(parent)
      if (byId.get(parent)?.type === "action.email" || hasEmailUpstream(parent, seen)) return true
    }
    return false
  }
  // The nearest email(s) before a wait-for-click on every path.
  const nearestEmails = (id: string, seen = new Set<string>()): JourneyNode[] => {
    const out: JourneyNode[] = []
    for (const parent of parents.get(id) ?? []) {
      if (seen.has(parent)) continue
      seen.add(parent)
      const parentNode = byId.get(parent)
      if (parentNode?.type === "action.email") out.push(parentNode)
      else out.push(...nearestEmails(parent, seen))
    }
    return out
  }
  for (const node of graph.nodes) {
    if (node.type !== "rule.wait_click") continue
    if (!hasEmailUpstream(node.id)) { issues.push({ nodeId: node.id, message: "Place this after a Send email step" }); continue }
    for (const emailNode of nearestEmails(node.id)) {
      const email = emailConfigSchema.safeParse(emailNode.config)
      if (!email.success) continue
      const links = email.data.links ?? []
      if (!links.length) issues.push({ nodeId: node.id, message: "The email before this has no link to track. Add a button or link" })
      else if ((email.data.clickMode ?? "main") === "main" && (!email.data.mainLink || !links.includes(email.data.mainLink))) issues.push({ nodeId: node.id, message: "Choose which link counts as a click in the email before this" })
    }
  }
  return { ok: true, graph, issues }
}

/** Click-tracking mode of an email step in a (stored) graph; "main" unless set to "any". */
export function emailClickMode(graph: JourneyGraph, nodeId: string): "main" | "any" {
  const node = graph.nodes.find((item) => item.id === nodeId)
  const parsed = node ? emailConfigSchema.safeParse(node.config) : null
  return parsed?.success && parsed.data.clickMode === "any" ? "any" : "main"
}
