"use server"

import { revalidatePath } from "next/cache"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { hasFeature, isLimitReached, limitOf } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { tokenFor } from "@/lib/whatsapp/account"
import { createTemplate, deleteTemplate, listTemplates } from "@/lib/whatsapp/client"
import { categoryFromMeta, contentFromMeta, statusFromMeta, toMetaTemplate, validateTemplateDraft, type TemplateContent, type TemplateDraft } from "@/lib/whatsapp/templates"
import type { ActionResult } from "@/actions/auth"

const variable = z.object({ index: z.number().int().min(1).max(20), label: z.string().trim().max(40), example: z.string().max(100), source: z.enum(["FIRST_NAME", "COMPANY", "NONE"]) })
const button = z.discriminatedUnion("type", [
  z.object({ type: z.literal("QUICK_REPLY"), text: z.string().max(60) }),
  z.object({ type: z.literal("URL"), text: z.string().max(60), url: z.string().max(500) }),
  z.object({ type: z.literal("PHONE_NUMBER"), text: z.string().max(60), phone: z.string().max(30) }),
])
const draftSchema = z.object({
  name: z.string().max(512),
  language: z.string().max(12),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
  content: z.object({ header: z.string().max(200).nullable(), body: z.string().max(2000), variables: z.array(variable).max(20), footer: z.string().max(200).nullable(), buttons: z.array(button).max(10) }),
})

async function manager() {
  const context = await requireOrg()
  if (context.membership.role !== "OWNER" && context.membership.role !== "ADMIN") return { error: "Only owners and admins can manage templates" } as const
  const entitlements = entitlementsOf(context.organization)
  if (!hasFeature(entitlements, "WA_CAMPAIGNS")) return { error: "WhatsApp templates are not part of your plan. Ask LeadHub to add them." } as const
  const account = await prisma.whatsAppAccount.findFirst({ where: { organizationId: context.organization.id, status: { in: ["CONNECTED", "PAUSED"] } }, orderBy: { connectedAt: "asc" } })
  if (!account) return { error: "Connect a WhatsApp number first" } as const
  const token = tokenFor(account)
  if (!token) return { error: "This number has no valid connection. Ask LeadHub to reconnect it." } as const
  return { context, entitlements, account, token } as const
}

function refresh() {
  revalidatePath("/dashboard/whatsapp/templates")
}

/** Checks a template against our rules without sending it, so the form can show every problem at once. */
export async function checkTemplate(input: unknown): Promise<ActionResult<{ issues: { field: string; message: string }[] }>> {
  await requireOrg()
  const parsed = draftSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the template and try again" }
  return { ok: true, data: { issues: validateTemplateDraft(parsed.data as TemplateDraft) } }
}

/** Sends a new template to Meta for approval and keeps a copy here, marked pending until Meta decides. */
export async function submitTemplate(input: unknown): Promise<ActionResult<{ id: string; status: string }>> {
  const ready = await manager()
  if ("error" in ready) return { ok: false, message: ready.error }
  const { context, entitlements, account, token } = ready
  const parsed = draftSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the template and try again" }
  const draft = parsed.data as TemplateDraft
  const issues = validateTemplateDraft(draft)
  if (issues.length > 0) return { ok: false, message: issues[0].message }

  const used = await prisma.whatsAppTemplate.count({ where: { organizationId: context.organization.id } })
  const limit = limitOf(entitlements, "waTemplates")
  if (isLimitReached(used, limit)) return { ok: false, message: `Your plan allows ${limit} templates and you have ${used}. Delete one you no longer use, or ask LeadHub to raise the limit.` }
  if (await prisma.whatsAppTemplate.findUnique({ where: { accountId_name_language: { accountId: account.id, name: draft.name, language: draft.language } } })) {
    return { ok: false, message: "You already have a template with this name in this language. Choose another name." }
  }

  const result = await createTemplate(token, account.wabaId, toMetaTemplate(draft))
  if (!result.ok) return { ok: false, message: result.info.message }
  const status = statusFromMeta(result.data.status) ?? "PENDING"
  try {
    const row = await prisma.whatsAppTemplate.create({
      data: {
        organizationId: context.organization.id,
        accountId: account.id,
        name: draft.name,
        language: draft.language,
        category: categoryFromMeta(result.data.category) ?? draft.category,
        status,
        metaTemplateId: result.data.id ?? null,
        content: draft.content as unknown as Prisma.InputJsonObject,
        createdById: context.user.id,
        decidedAt: status === "PENDING" ? null : new Date(),
      },
    })
    refresh()
    return { ok: true, data: { id: row.id, status: row.status } }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, message: "A template with this name already exists." }
    throw error
  }
}

/** Brings this company's template list in line with Meta: new statuses, templates made in Meta's own dashboard, and ones deleted there. */
export async function syncTemplates(): Promise<ActionResult<{ updated: number; added: number; removed: number }>> {
  const ready = await manager()
  if ("error" in ready) return { ok: false, message: ready.error }
  const { context, account, token } = ready
  const result = await listTemplates(token, account.wabaId)
  if (!result.ok) return { ok: false, message: result.info.message }
  const existing = await prisma.whatsAppTemplate.findMany({ where: { accountId: account.id } })
  const known = new Map(existing.map((row) => [`${row.name}|${row.language}`, row]))
  let updated = 0
  let added = 0
  const seen = new Set<string>()
  for (const meta of result.data) {
    if (!meta.name || !meta.language) continue
    const key = `${meta.name}|${meta.language}`
    seen.add(key)
    const status = statusFromMeta(meta.status) ?? "PENDING"
    const category = categoryFromMeta(meta.category) ?? "UTILITY"
    const row = known.get(key)
    const reason = meta.rejected_reason && meta.rejected_reason.toUpperCase() !== "NONE" ? meta.rejected_reason : null
    if (row) {
      // A template made in Meta's own dashboard has no copy of ours worth keeping, so its content follows Meta.
      if (!row.madeHere) {
        const fresh = contentFromMeta(meta.components)
        if (JSON.stringify(fresh) !== JSON.stringify(row.content)) {
          await prisma.whatsAppTemplate.update({ where: { id: row.id }, data: { content: fresh as unknown as Prisma.InputJsonObject } })
          updated++
        }
      }
      const changed = row.status !== status || row.category !== category || row.metaTemplateId !== (meta.id ?? null) || (row.rejectedReason ?? null) !== reason
      if (changed) {
        await prisma.whatsAppTemplate.update({ where: { id: row.id }, data: { status, category, metaTemplateId: meta.id ?? row.metaTemplateId, rejectedReason: reason, qualityScore: meta.quality_score?.score ?? row.qualityScore, decidedAt: status === "PENDING" ? null : (row.decidedAt ?? new Date()) } })
        updated++
      }
    } else {
      await prisma.whatsAppTemplate.create({
        data: { organizationId: context.organization.id, accountId: account.id, name: meta.name, language: meta.language, category, status, metaTemplateId: meta.id ?? null, content: contentFromMeta(meta.components) as unknown as Prisma.InputJsonObject, rejectedReason: reason, qualityScore: meta.quality_score?.score ?? null, madeHere: false, decidedAt: status === "PENDING" ? null : new Date() },
      })
      added++
    }
  }
  const gone = existing.filter((row) => !seen.has(`${row.name}|${row.language}`))
  if (gone.length) await prisma.whatsAppTemplate.deleteMany({ where: { id: { in: gone.map((row) => row.id) } } })
  refresh()
  return { ok: true, data: { updated, added, removed: gone.length } }
}

export async function removeTemplate(templateId: string): Promise<ActionResult> {
  const ready = await manager()
  if ("error" in ready) return { ok: false, message: ready.error }
  const { context, account, token } = ready
  const row = await prisma.whatsAppTemplate.findFirst({ where: { id: templateId, organizationId: context.organization.id } })
  if (!row) return { ok: false, message: "Template not found" }
  const result = await deleteTemplate(token, account.wabaId, row.name, row.metaTemplateId)
  // "Not found" at Meta means it is already gone there, so removing our copy is the right outcome.
  if (!result.ok && result.status !== 404 && result.code !== 132001) return { ok: false, message: result.info.message }
  await prisma.whatsAppTemplate.delete({ where: { id: row.id } })
  refresh()
  return { ok: true }
}

export type TemplateRow = { id: string; name: string; language: string; category: string; status: string; reason: string | null; content: TemplateContent; madeHere: boolean; submittedAt: string }
