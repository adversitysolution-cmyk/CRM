"use server"

import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import type { ActionResult } from "@/actions/auth"
import { MAX_EMAIL_DESIGN_BYTES, MAX_GRAPH_BYTES, validateJourneyGraph, type GraphIssue, type JourneyGraph } from "@/lib/journeys/graph"
import { compileJourneyEmails, stripCompiled } from "@/lib/journeys/email-compile"
import { verifyJourneyReferences } from "@/lib/journeys/references"
import { verifyWhatsAppSteps } from "@/lib/journeys/whatsapp-references"
import { entitlementsOf } from "@/lib/plan-service"
import { compileEmailDesign } from "@/lib/campaign-design-compile"
import { designSchema } from "@/lib/campaign-design"
import { sendMail } from "@/lib/mailer"
import { rateLimit } from "@/lib/rate-limit"

// Journeys send email to leads on the workspace's behalf, so they carry the
// same restriction as campaigns: owners and admins only.
function requireJourneyManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") throw new Error("Only workspace owners and admins can manage journeys")
}

// Upper bound on non-archived journeys per workspace, so a runaway script
// can't create unbounded rows.
const MAX_JOURNEYS = 200

const idSchema = z.string().min(1).max(64)
const detailsSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120, "Use 120 characters or fewer"),
  description: z.string().trim().max(500, "Use 500 characters or fewer").optional(),
})

async function ownJourney(organizationId: string, id: string) {
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) return null
  return prisma.journey.findFirst({ where: { id: parsed.data, organizationId, status: { not: "ARCHIVED" } } })
}

export type CreateJourneyResult = ActionResult<{ id: string }>

export async function createJourney(_prev: unknown, formData: FormData): Promise<CreateJourneyResult> {
  const { organization, membership, user } = await requireOrg()
  requireJourneyManager(membership.role)
  const parsed = detailsSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") || undefined,
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  if (await prisma.journey.count({ where: { organizationId: organization.id, status: { not: "ARCHIVED" } } }) >= MAX_JOURNEYS) {
    return { ok: false, message: `You can have up to ${MAX_JOURNEYS} journeys. Archive some to create more.` }
  }
  const journey = await prisma.journey.create({
    data: {
      organizationId: organization.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      createdById: user.id,
    },
    select: { id: true },
  })
  revalidatePath("/dashboard/journeys")
  revalidatePath("/dashboard/plans")
  return { ok: true, data: { id: journey.id } }
}

export async function updateJourneyDetails(journeyId: string, data: { name: string; description: string }): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireJourneyManager(membership.role)
  const parsed = detailsSchema.safeParse(data)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the journey details" }
  const journey = await ownJourney(organization.id, journeyId)
  if (!journey) return { ok: false, message: "Journey not found" }
  await prisma.journey.update({
    where: { id: journey.id },
    data: { name: parsed.data.name, description: parsed.data.description || null },
  })
  revalidatePath("/dashboard/journeys")
  revalidatePath("/dashboard/plans")
  revalidatePath(`/dashboard/journeys/${journey.id}`)
  return { ok: true }
}

export async function duplicateJourney(journeyId: string): Promise<ActionResult<{ id: string }>> {
  const { organization, membership, user } = await requireOrg()
  requireJourneyManager(membership.role)
  const original = await ownJourney(organization.id, journeyId)
  if (!original) return { ok: false, message: "Journey not found" }
  if (await prisma.journey.count({ where: { organizationId: organization.id, status: { not: "ARCHIVED" } } }) >= MAX_JOURNEYS) {
    return { ok: false, message: `You can have up to ${MAX_JOURNEYS} journeys. Archive some to create more.` }
  }
  // Copies the design only. Enrollments, history and activation never carry
  // over: the copy is always a fresh draft.
  const copy = await prisma.journey.create({
    data: {
      organizationId: organization.id,
      name: `${original.name} (copy)`.slice(0, 120),
      description: original.description,
      draftGraph: original.draftGraph ?? {},
      settings: original.settings ?? {},
      createdById: user.id,
    },
    select: { id: true },
  })
  revalidatePath("/dashboard/journeys")
  revalidatePath("/dashboard/plans")
  return { ok: true, data: { id: copy.id } }
}

// "Delete" is a soft archive: sent-message history stays intact for reports,
// and a live journey must be paused first so leads are never dropped mid-flow.
export async function archiveJourney(journeyId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireJourneyManager(membership.role)
  const journey = await ownJourney(organization.id, journeyId)
  if (!journey) return { ok: false, message: "Journey not found" }
  if (journey.status === "ACTIVE") return { ok: false, message: "Pause this journey before deleting it" }
  const changed = await prisma.journey.updateMany({
    where: { id: journey.id, organizationId: organization.id, status: { in: ["DRAFT", "PAUSED"] } },
    data: { status: "ARCHIVED", archivedAt: new Date() },
  })
  if (!changed.count) return { ok: false, message: "This journey changed. Refresh and try again" }
  revalidatePath("/dashboard/journeys")
  revalidatePath("/dashboard/plans")
  return { ok: true }
}

// Drafts may be incomplete, so structural issues (unconnected steps, missing
// trigger) are returned as warnings but still saved. A malformed or oversized
// graph is rejected outright — the client is never trusted, and email HTML,
// links and senders are rebuilt/verified on the server.
export async function saveJourneyGraph(journeyId: string, graph: unknown): Promise<ActionResult<{ issues: GraphIssue[]; savedAt: string; graph: JourneyGraph }>> {
  const { organization, membership } = await requireOrg()
  requireJourneyManager(membership.role)
  let size = Infinity
  try { size = JSON.stringify(graph)?.length ?? Infinity } catch { /* not serializable */ }
  if (size > MAX_GRAPH_BYTES) return { ok: false, message: "This journey is too large to save" }
  const shape = validateJourneyGraph(graph)
  if (!shape.ok) return { ok: false, message: shape.issues[0]?.message ?? "The journey design is not valid" }
  const journey = await ownJourney(organization.id, journeyId)
  if (!journey) return { ok: false, message: "Journey not found" }
  const compiled = await compileJourneyEmails(organization.id, shape.graph)
  const final = validateJourneyGraph(compiled.graph)
  if (!final.ok) return { ok: false, message: final.issues[0]?.message ?? "The journey design is not valid" }
  const saved = await prisma.journey.update({ where: { id: journey.id }, data: { draftGraph: final.graph as Prisma.InputJsonValue }, select: { updatedAt: true } })
  revalidatePath(`/dashboard/journeys/${journey.id}`)
  revalidatePath("/dashboard/plans")
  const references = [...(await verifyJourneyReferences(organization.id, final.graph)), ...(await verifyWhatsAppSteps(organization.id, entitlementsOf(organization), final.graph))]
  return { ok: true, data: { issues: [...final.issues, ...compiled.issues, ...references], savedAt: saved.updatedAt.toISOString(), graph: stripCompiled(final.graph) } }
}

const testEmailSchema = z.object({
  senderId: z.string().min(1).max(64),
  subject: z.string().trim().min(1).max(200),
  design: designSchema,
})

export async function sendJourneyTestEmail(journeyId: string, input: unknown, to: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireJourneyManager(membership.role)
  const address = z.string().trim().email().max(254).safeParse(to)
  if (!address.success) return { ok: false, message: "Enter a valid test email address" }
  const parsed = testEmailSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Choose a sender, add a subject and design the email first" }
  if (JSON.stringify(parsed.data.design).length > MAX_EMAIL_DESIGN_BYTES) return { ok: false, message: "This email is too large" }
  if (!await ownJourney(organization.id, journeyId)) return { ok: false, message: "Journey not found" }
  const sender = await prisma.campaignSender.findFirst({ where: { id: parsed.data.senderId, organizationId: organization.id, verifiedAt: { not: null } } })
  if (!sender) return { ok: false, message: "Choose a verified sender" }
  const compiled = compileEmailDesign(parsed.data.design)
  if (!compiled.ok) return { ok: false, message: compiled.message }
  const limited = await rateLimit(`journey-test:${organization.id}`, 10, 60 * 60_000)
  if (!limited.allowed) return { ok: false, message: "Test email limit reached. Try again later" }
  const result = await sendMail({
    to: address.data,
    from: { name: sender.name.replace(/[\r\n]/g, " "), address: sender.email },
    subject: `[Test] ${parsed.data.subject}`.replace(/[\r\n]/g, " "),
    html: compiled.html,
    text: compiled.text,
  })
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}

/**
 * Whether this journey steps aside when a person gets in touch with a lead (they reply, call, or the lead writes back).
 * On by default. Turn it off for a journey that should keep going whatever the team does, such as after-sales care.
 */
export async function setJourneyHoldSetting(journeyId: string, holdOnHumanContact: boolean): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireJourneyManager(membership.role)
  const journey = await ownJourney(organization.id, journeyId)
  if (!journey) return { ok: false, message: "Journey not found" }
  const current = typeof journey.settings === "object" && journey.settings !== null && !Array.isArray(journey.settings) ? (journey.settings as Record<string, unknown>) : {}
  await prisma.journey.update({ where: { id: journey.id }, data: { settings: { ...current, holdOnHumanContact: !!holdOnHumanContact } as Prisma.InputJsonValue } })
  revalidatePath(`/dashboard/journeys/${journey.id}`)
  return { ok: true }
}
