import "server-only"
import { prisma } from "@/lib/db"
import { hasFeature, type Entitlements } from "@/lib/entitlements"
import { blanksToFill, purchaseTokensIn } from "@/lib/journeys/whatsapp-rules"
import type { TemplateContent } from "@/lib/whatsapp/templates"
import type { GraphIssue, JourneyGraph } from "@/lib/journeys/graph"

/**
 * Checks, on the server, that every WhatsApp step points at a template that can really be sent: it belongs to this company,
 * Meta approved it, LeadHub can send its kind, and every blank is filled. The plan must also include WhatsApp in journeys.
 * The browser could send any id, so nothing it says is trusted.
 */
export async function verifyWhatsAppSteps(organizationId: string, entitlements: Entitlements, graph: JourneyGraph): Promise<GraphIssue[]> {
  const steps = graph.nodes.filter((node) => node.type === "action.whatsapp")
  if (!steps.length) return []
  if (!hasFeature(entitlements, "WHATSAPP") || !hasFeature(entitlements, "WA_JOURNEYS")) {
    return steps.map((node) => ({ nodeId: node.id, message: "Your plan does not include WhatsApp in journeys" }))
  }
  const reviewUrl = (await prisma.organization.findUnique({ where: { id: organizationId }, select: { reviewUrl: true } }))?.reviewUrl ?? null
  const ids = [...new Set(steps.map((node) => (node.config as { templateId?: string }).templateId).filter((id): id is string => !!id))]
  const templates = ids.length ? await prisma.whatsAppTemplate.findMany({ where: { organizationId, id: { in: ids } } }) : []
  const byId = new Map(templates.map((template) => [template.id, template]))
  const issues: GraphIssue[] = []
  for (const node of steps) {
    const config = node.config as { templateId?: string; values?: Record<string, string> }
    if (!config.templateId) continue
    const template = byId.get(config.templateId)
    if (!template) { issues.push({ nodeId: node.id, message: "The chosen WhatsApp template no longer exists. Choose another" }); continue }
    if (template.status !== "APPROVED") { issues.push({ nodeId: node.id, message: "This template is not approved by Meta yet, so it cannot be sent" }); continue }
    const content = template.content as unknown as TemplateContent
    if (content.unsupported) { issues.push({ nodeId: node.id, message: `LeadHub cannot send this kind of template yet: ${content.unsupported}` }); continue }
    const blanks = blanksToFill(content.variables ?? [], config.values)
    if (Object.values(config.values ?? {}).some((text) => purchaseTokensIn(text).includes("{review_link}")) && !reviewUrl) { issues.push({ nodeId: node.id, message: "This step uses {review_link} but no review link is set. Add it in Settings" }); continue }
    if (blanks.length) issues.push({ nodeId: node.id, message: `Fill in: ${blanks.map((blank) => blank.label).join(", ")}` })
  }
  return issues
}
