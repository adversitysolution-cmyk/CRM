"use server"

import { gate } from "@/lib/setup-gate"
import { graphNeeds } from "@/lib/setup-rules"
import { revalidatePath } from "next/cache"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { previewAudience, getOrgLeads, searchOrgLeads } from "@/lib/audience-preview"
import { compileJourneyEmails } from "@/lib/journeys/email-compile"
import { verifyJourneyReferences } from "@/lib/journeys/references"
import { verifyWhatsAppSteps } from "@/lib/journeys/whatsapp-references"
import { entitlementsOf } from "@/lib/plan-service"
import type { Entitlements } from "@/lib/entitlements"
import { enrollLeads } from "@/lib/journeys/enroll"
import { nodeTypeDef, parseStoredGraph, validateJourneyGraph, type JourneyGraph } from "@/lib/journeys/graph"
import type { ActionResult } from "@/actions/auth"

const MAX_ENROLL = 10_000

function requireManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") throw new Error("Only workspace owners and admins can manage journeys")
}

async function ownJourney(organizationId: string, id: string) {
  if (typeof id !== "string" || !id || id.length > 64) return null
  return prisma.journey.findFirst({ where: { id, organizationId, status: { not: "ARCHIVED" } } })
}

/**
 * Re-validates and re-compiles the saved draft on the server and returns the
 * graph to freeze. Nothing the browser says about readiness is trusted: every
 * step must be complete and every sender must still be verified.
 */
async function prepareGraph(organizationId: string, entitlements: Entitlements, draft: unknown): Promise<{ ok: true; graph: JourneyGraph } | { ok: false; message: string }> {
  const shape = validateJourneyGraph(parseStoredGraph(draft))
  if (!shape.ok) return { ok: false, message: shape.issues[0]?.message ?? "The journey design is not valid" }
  const compiled = await compileJourneyEmails(organizationId, shape.graph)
  const final = validateJourneyGraph(compiled.graph)
  if (!final.ok) return { ok: false, message: final.issues[0]?.message ?? "The journey design is not valid" }
  const issues = [...final.issues, ...compiled.issues, ...(await verifyJourneyReferences(organizationId, final.graph)), ...(await verifyWhatsAppSteps(organizationId, entitlements, final.graph))]
  if (issues.length) {
    const first = issues[0]
    const label = first.nodeId ? nodeTypeDef(final.graph.nodes.find((node) => node.id === first.nodeId)?.type ?? "")?.label : undefined
    return { ok: false, message: `${label ? `${label}: ` : ""}${first.message}${issues.length > 1 ? ` (and ${issues.length - 1} more to fix)` : ""}` }
  }
  return { ok: true, graph: final.graph }
}

export async function previewJourneyAudience(journeyId: string, input: unknown) {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  if (!await ownJourney(organization.id, journeyId)) return { ok: false as const, message: "Journey not found" }
  const preview = await previewAudience(organization, input)
  if (!preview.ok) return preview
  return { ok: true as const, data: { ...preview.result, recipients: preview.result.recipients.map((row) => ({ ...row, receivedAt: row.receivedAt.toISOString() })) } }
}

export async function searchJourneyLeads(journeyId: string, query: string) {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  if (!await ownJourney(organization.id, journeyId)) return []
  return searchOrgLeads(organization.id, query)
}

export async function getJourneyLeads(journeyId: string, leadIds: string[]) {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  if (!await ownJourney(organization.id, journeyId)) return []
  return getOrgLeads(organization.id, leadIds)
}

type EnrollCounts = { enrolled: number; skippedNoEmail: number; alreadyEnrolled: number }

async function enrollAudience(organization: { id: string; timezone: string }, journeyId: string, versionId: string, graph: JourneyGraph, audience: unknown): Promise<{ ok: true; counts: EnrollCounts } | { ok: false; message: string }> {
  const preview = await previewAudience(organization, audience, MAX_ENROLL + 1)
  if (!preview.ok) return { ok: false, message: preview.message }
  if (preview.result.eligible === 0) return { ok: false, message: "No eligible leads match this selection" }
  if (preview.result.eligible > MAX_ENROLL) return { ok: false, message: `Select ${MAX_ENROLL.toLocaleString()} leads or fewer at a time` }
  const counts = await enrollLeads({ organizationId: organization.id, journeyId, versionId, graph, leadIds: preview.result.recipients.map((row) => row.id) })
  return { ok: true, counts }
}

/** First launch: freezes version 1, activates the journey and enrolls the chosen leads. */
export async function launchJourney(journeyId: string, audience: unknown | null): Promise<ActionResult<EnrollCounts>> {
  const { organization, membership, user } = await requireOrg()
  requireManager(membership.role)
  const journey = await ownJourney(organization.id, journeyId)
  if (!journey) return { ok: false, message: "Journey not found" }
  if (journey.status !== "DRAFT") return { ok: false, message: "This journey has already been launched" }
  const blocked = await gate(organization, graphNeeds(parseStoredGraph(journey.draftGraph).nodes))
  if (blocked) return blocked
  const prepared = await prepareGraph(organization.id, entitlementsOf(organization), journey.draftGraph)
  if (!prepared.ok) return { ok: false, message: prepared.message }
  // An automatic journey (new lead, form, stage) can go live with no one in it:
  // leads enter as the trigger fires. A manual journey must start with chosen leads.
  const automatic = prepared.graph.nodes.some((node) => node.type !== "trigger.leads" && nodeTypeDef(node.type)?.category === "trigger")
  const startWith = audience !== null && audience !== undefined
  if (!automatic && !startWith) return { ok: false, message: "Choose the leads to start with" }
  if (startWith) {
    // Check the audience before activating so a bad selection never leaves a live, empty journey.
    const check = await previewAudience(organization, audience, 1)
    if (!check.ok) return { ok: false, message: check.message }
    if (check.result.eligible === 0) return { ok: false, message: "No eligible leads match this selection" }
    if (check.result.eligible > MAX_ENROLL) return { ok: false, message: `Select ${MAX_ENROLL.toLocaleString()} leads or fewer at a time` }
  }

  const version = await prisma.$transaction(async (tx) => {
    const created = await tx.journeyVersion.create({ data: { journeyId: journey.id, version: 1, graph: prepared.graph as Prisma.InputJsonValue, createdById: user.id } })
    const changed = await tx.journey.updateMany({
      where: { id: journey.id, organizationId: organization.id, status: "DRAFT" },
      data: { status: "ACTIVE", activeVersionId: created.id, activatedAt: new Date(), pausedAt: null },
    })
    if (!changed.count) throw new Error("This journey was already launched")
    return created
  }).catch((error: unknown) => (error instanceof Error ? error : new Error("Could not launch the journey")))
  if (version instanceof Error) return { ok: false, message: version.message }

  revalidatePath("/dashboard/journeys")

  revalidatePath("/dashboard/plans")
  revalidatePath(`/dashboard/journeys/${journey.id}`)
  if (!startWith) return { ok: true, data: { enrolled: 0, skippedNoEmail: 0, alreadyEnrolled: 0 } }
  const enrolled = await enrollAudience(organization, journey.id, version.id, prepared.graph, audience)
  if (!enrolled.ok) return { ok: false, message: `The journey is live but no leads were added: ${enrolled.message}. Use “Add leads”.` }
  return { ok: true, data: enrolled.counts }
}

/** Adds more leads to a live or paused journey on its current published version. */
export async function addLeadsToJourney(journeyId: string, audience: unknown): Promise<ActionResult<EnrollCounts>> {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  const journey = await ownJourney(organization.id, journeyId)
  if (!journey || !journey.activeVersionId || !["ACTIVE", "PAUSED"].includes(journey.status)) return { ok: false, message: "Launch the journey before adding leads" }
  const version = await prisma.journeyVersion.findFirst({ where: { id: journey.activeVersionId, journeyId: journey.id }, select: { id: true, graph: true } })
  if (!version) return { ok: false, message: "Published version not found" }
  const enrolled = await enrollAudience(organization, journey.id, version.id, parseStoredGraph(version.graph), audience)
  if (!enrolled.ok) return { ok: false, message: enrolled.message }
  revalidatePath(`/dashboard/journeys/${journey.id}`)
  return { ok: true, data: enrolled.counts }
}

/** Publishes the saved draft as a new version for leads added from now on. Leads already inside keep their original path. */
export async function publishJourneyChanges(journeyId: string): Promise<ActionResult<{ version: number }>> {
  const { organization, membership, user } = await requireOrg()
  requireManager(membership.role)
  const journey = await ownJourney(organization.id, journeyId)
  if (!journey || !["ACTIVE", "PAUSED"].includes(journey.status)) return { ok: false, message: "Only a launched journey can be published" }
  const blocked = await gate(organization, graphNeeds(parseStoredGraph(journey.draftGraph).nodes))
  if (blocked) return blocked
  const prepared = await prepareGraph(organization.id, entitlementsOf(organization), journey.draftGraph)
  if (!prepared.ok) return { ok: false, message: prepared.message }
  const created = await prisma.$transaction(async (tx) => {
    const latest = await tx.journeyVersion.aggregate({ where: { journeyId: journey.id }, _max: { version: true } })
    const version = await tx.journeyVersion.create({ data: { journeyId: journey.id, version: (latest._max.version ?? 0) + 1, graph: prepared.graph as Prisma.InputJsonValue, createdById: user.id } })
    await tx.journey.update({ where: { id: journey.id }, data: { activeVersionId: version.id } })
    return version
  }).catch(() => null)
  if (!created) return { ok: false, message: "Could not publish. Try again" }
  revalidatePath(`/dashboard/journeys/${journey.id}`)
  revalidatePath("/dashboard/plans")
  return { ok: true, data: { version: created.version } }
}

export async function pauseJourney(journeyId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  const changed = await prisma.journey.updateMany({ where: { id: journeyId, organizationId: organization.id, status: "ACTIVE" }, data: { status: "PAUSED", pausedAt: new Date() } })
  if (!changed.count) return { ok: false, message: "Only a live journey can be paused" }
  revalidatePath("/dashboard/journeys")
  revalidatePath("/dashboard/plans")
  revalidatePath(`/dashboard/journeys/${journeyId}`)
  return { ok: true }
}

export async function resumeJourney(journeyId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireManager(membership.role)
  const changed = await prisma.journey.updateMany({ where: { id: journeyId, organizationId: organization.id, status: "PAUSED", activeVersionId: { not: null } }, data: { status: "ACTIVE", pausedAt: null } })
  if (!changed.count) return { ok: false, message: "Only a paused journey can be resumed" }
  revalidatePath("/dashboard/journeys")
  revalidatePath("/dashboard/plans")
  revalidatePath(`/dashboard/journeys/${journeyId}`)
  return { ok: true }
}
