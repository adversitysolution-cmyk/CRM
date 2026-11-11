import "server-only"
import { load } from "cheerio"
import { prisma } from "@/lib/db"
import { compileEmailDesign } from "@/lib/campaign-design-compile"
import { emailConfigSchema, type GraphIssue, type JourneyGraph } from "@/lib/journeys/graph"
import { normalizeLink } from "@/lib/journeys/email-links"

export function linksFromHtml(html: string): string[] {
  const $ = load(html, null, false)
  const found = new Set<string>()
  $("a[href]").each((_i, node) => {
    const normalized = normalizeLink($(node).attr("href") || "")
    if (normalized) found.add(normalized)
  })
  return [...found].slice(0, 50)
}

/**
 * The client only ever sends the editable parts of an email (sender, subject,
 * design, click settings). Everything derived from them — the sanitised HTML,
 * plain text and link list — is rebuilt here, and the sender must belong to
 * this workspace and be verified, so none of it can be forged from the browser.
 */
export async function compileJourneyEmails(organizationId: string, graph: JourneyGraph): Promise<{ graph: JourneyGraph; issues: GraphIssue[] }> {
  const issues: GraphIssue[] = []
  const senderIds = new Set<string>()
  for (const node of graph.nodes) {
    const parsed = node.type === "action.email" ? emailConfigSchema.safeParse(node.config) : null
    if (parsed?.success && parsed.data.senderId) senderIds.add(parsed.data.senderId)
  }
  const verified = new Set(senderIds.size
    ? (await prisma.campaignSender.findMany({ where: { organizationId, id: { in: [...senderIds] }, verifiedAt: { not: null } }, select: { id: true } })).map((row) => row.id)
    : [])
  const nodes = graph.nodes.map((node) => {
    if (node.type !== "action.email") return node
    const parsed = emailConfigSchema.safeParse(node.config)
    if (!parsed.success) return node
    const rest = parsed.data
    const config: Record<string, unknown> = { ...rest, clickMode: rest.clickMode ?? "main" }
    delete config.html
    delete config.text
    if (rest.senderId && !verified.has(rest.senderId)) {
      delete config.senderId
      issues.push({ nodeId: node.id, message: "The chosen sender is not available. Choose a verified sender" })
    }
    delete config.links
    if (rest.design) {
      const compiled = compileEmailDesign(rest.design)
      if (compiled.ok) {
        const links = linksFromHtml(compiled.html)
        config.html = compiled.html
        config.text = compiled.text
        config.links = links
        if (config.clickMode === "main") {
          if (!rest.mainLink || !links.includes(rest.mainLink)) { if (links[0]) config.mainLink = links[0]; else delete config.mainLink }
        }
      } else {
        config.links = []
        issues.push({ nodeId: node.id, message: compiled.message })
      }
    } else config.links = []
    return { ...node, config }
  })
  return { graph: { ...graph, nodes }, issues }
}

/** What the browser needs: never ship the compiled HTML back and forth. */
export function stripCompiled(graph: JourneyGraph): JourneyGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      if (node.type !== "action.email") return node
      const config = { ...node.config }
      delete config.html
      delete config.text
      return { ...node, config }
    }),
  }
}
