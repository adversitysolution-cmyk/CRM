"use server"

import { z } from "zod"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { randomToken, encrypt } from "@/lib/crypto"
import { ingestLeads } from "@/lib/ingest"
import { validateMetaPage, subscribePageToLeadgen } from "@/lib/meta"
import type { ActionResult } from "@/actions/auth"

function requireSourceManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") {
    throw new Error("Only workspace owners and admins can manage lead sources")
  }
}

const SOURCE_TYPES = [
  "WEBHOOK",
  "GOOGLE_FORMS",
  "MICROSOFT_FORMS",
  "GOOGLE_ADS",
  "META_LEAD_ADS",
] as const

const createSchema = z.object({
  type: z.enum(SOURCE_TYPES),
  name: z.string().trim().min(1, "Name is required").max(100),
  pipelineId: z.string().trim().optional(),
  pageId: z.string().trim().optional(),
  pageAccessToken: z.string().trim().optional(),
})

export async function createSource(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireSourceManager(membership.role)

  const parsed = createSchema.safeParse({
    type: formData.get("type"),
    name: formData.get("name"),
    pipelineId: formData.get("pipelineId") ?? undefined,
    pageId: formData.get("pageId") ?? undefined,
    pageAccessToken: formData.get("pageAccessToken") ?? undefined,
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }
  const { type, name, pageId, pageAccessToken } = parsed.data

  let pipelineId: string | undefined
  if (parsed.data.pipelineId) {
    const pipeline = await prisma.pipeline.findFirst({
      where: { id: parsed.data.pipelineId, organizationId: organization.id },
      select: { id: true },
    })
    if (!pipeline) return { ok: false, message: "Choose a valid pipeline" }
    pipelineId = pipeline.id
  }

  const token = randomToken(32)
  let externalRef: string | undefined
  let credentialsEnc: string | undefined

  if (type === "META_LEAD_ADS") {
    if (!pageId || !pageAccessToken) {
      return { ok: false, message: "Page ID and Page access token are required" }
    }
    const existing = await prisma.leadSource.findFirst({
      where: { type: "META_LEAD_ADS", externalRef: pageId },
    })
    if (existing) {
      return { ok: false, message: "This Page is already connected" }
    }
    const page = await validateMetaPage(pageId, pageAccessToken)
    if (!page) {
      return { ok: false, message: "Could not verify this Page ID and access token" }
    }
    const subscribed = await subscribePageToLeadgen(pageId, pageAccessToken)
    if (!subscribed) {
      return { ok: false, message: "Could not subscribe the Page to lead events" }
    }
    externalRef = pageId
    credentialsEnc = encrypt(pageAccessToken)
  }

  if (type === "GOOGLE_ADS") {
    credentialsEnc = encrypt(randomToken(24))
  }

  const source = await prisma.leadSource.create({
    data: {
      organizationId: organization.id,
      type,
      name,
      token,
      pipelineId,
      externalRef,
      credentialsEnc,
    },
  })

  revalidatePath("/dashboard/sources")
  redirect(`/dashboard/sources/${source.id}`)
}

const updateSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(100),
})

export async function updateSource(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireSourceManager(membership.role)
  const parsed = updateSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  const result = await prisma.leadSource.updateMany({
    where: { id: parsed.data.id, organizationId: organization.id, type: { not: "FORM" } },
    data: { name: parsed.data.name },
  })
  if (result.count === 0) return { ok: false, message: "Source not found" }

  revalidatePath(`/dashboard/sources/${parsed.data.id}`)
  return { ok: true }
}

/** Which pipeline this source's future leads land on — existing leads already ingested are untouched. */
/** `null` means new leads wait outside every pipeline until someone adds them. */
export async function setSourcePipeline(id: string, pipelineId: string | null): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireSourceManager(membership.role)

  const pipeline = pipelineId
    ? await prisma.pipeline.findFirst({
        where: { id: pipelineId, organizationId: organization.id },
        select: { id: true },
      })
    : null
  if (pipelineId && !pipeline) return { ok: false, message: "Choose a valid pipeline" }

  const result = await prisma.leadSource.updateMany({
    where: { id, organizationId: organization.id, type: { not: "FORM" } },
    data: { pipelineId: pipeline?.id ?? null },
  })
  if (result.count === 0) return { ok: false, message: "Source not found" }

  revalidatePath(`/dashboard/sources/${id}`)
  return { ok: true }
}

/** Every new lead from this source is assigned to this person at ingest — null clears it (unassigned, as before). */
export async function setSourceDefaultAssignee(id: string, userId: string | null): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireSourceManager(membership.role)

  if (userId) {
    const membership = await prisma.membership.findFirst({
      where: { organizationId: organization.id, userId, role: { in: ["TELECALLER", "MEMBER"] }, user: { active: true } },
      select: { id: true },
    })
    if (!membership) return { ok: false, message: "Choose an active telecaller or member" }
  }

  const result = await prisma.leadSource.updateMany({
    where: { id, organizationId: organization.id, type: { not: "FORM" } },
    data: { defaultAssigneeId: userId },
  })
  if (result.count === 0) return { ok: false, message: "Source not found" }

  revalidatePath(`/dashboard/sources/${id}`)
  return { ok: true }
}

export async function toggleSource(id: string, active: boolean): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireSourceManager(membership.role)
  const result = await prisma.leadSource.updateMany({
    where: { id, organizationId: organization.id, type: { not: "FORM" } },
    data: { active },
  })
  if (result.count === 0) return { ok: false, message: "Source not found" }
  revalidatePath(`/dashboard/sources/${id}`)
  revalidatePath("/dashboard/sources")
  return { ok: true }
}

export async function deleteSource(id: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireSourceManager(membership.role)
  const result = await prisma.leadSource.deleteMany({
    where: { id, organizationId: organization.id, type: { not: "FORM" } },
  })
  if (result.count === 0) return { ok: false, message: "Source not found" }
  revalidatePath("/dashboard/sources")
  redirect("/dashboard/sources")
}

export async function sendTestLead(id: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireSourceManager(membership.role)
  const source = await prisma.leadSource.findFirst({
    where: { id, organizationId: organization.id, type: { not: "FORM" } },
  })
  if (!source) return { ok: false, message: "Source not found" }
  if (source.type === "FORM") return { ok: false, message: "Form sources are managed from Forms" }

  await ingestLeads({
    organizationId: organization.id,
    source,
    payload: { name: "Test Lead", test: "true" },
  })

  revalidatePath(`/dashboard/sources/${id}`)
  revalidatePath("/dashboard/leads")
  revalidatePath("/dashboard")
  return { ok: true }
}
