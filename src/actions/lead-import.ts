"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { getEntryStageForPipeline } from "@/lib/stage"
import { countryForTimeZone, phoneLookupForms } from "@/lib/phone"
import { CUSTOM_FIELD_TYPES, type CustomFieldDef } from "@/lib/custom-fields"
import { checkRecord, contactKeys, IMPORT_CHUNK_SIZE, MAX_IMPORT_ROWS, type ImportRecord } from "@/lib/lead-import"
import { parseInterestCell } from "@/lib/interest"
import { listCustomFields } from "@/lib/queries/custom-fields"
import { createCustomerDetail } from "@/actions/custom-fields"
import type { ActionResult } from "@/actions/auth"

async function requireImporter() {
  const context = await requireOrg()
  if (context.membership.role !== "OWNER" && context.membership.role !== "ADMIN") return null
  return context
}
const DENIED = { ok: false as const, message: "Only owners and admins can import customers" }

const recordSchema = z.object({
  name: z.string().max(2000),
  phone: z.string().max(2000),
  email: z.string().max(2000),
  notes: z.string().max(2000),
  interest: z.string().max(2000).default(""),
  custom: z.record(z.string().max(64), z.string().max(2000)),
})
const recordsSchema = z.array(recordSchema).max(IMPORT_CHUNK_SIZE)

export type RowProblem = { index: number; reason: string }

/** Which of the given phones and emails already belong to a customer in this company. */
async function findExisting(organizationId: string, checked: { phone: string | null; email: string | null }[]) {
  const phoneForms = [...new Set(checked.flatMap((row) => (row.phone ? phoneLookupForms(row.phone) : [])))]
  const emails = [...new Set(checked.flatMap((row) => (row.email ? [row.email] : [])))]
  if (!phoneForms.length && !emails.length) return { phones: new Set<string>(), emails: new Set<string>() }
  const rows = await prisma.lead.findMany({
    where: { organizationId, OR: [...(phoneForms.length ? [{ phone: { in: phoneForms } }] : []), ...(emails.length ? [{ email: { in: emails } }] : [])] },
    select: { phone: true, email: true },
  })
  return { phones: new Set(rows.flatMap((row) => (row.phone ? [row.phone] : []))), emails: new Set(rows.flatMap((row) => (row.email ? [row.email.toLowerCase()] : []))) }
}

const isExisting = (row: { phone: string | null; email: string | null }, existing: Awaited<ReturnType<typeof findExisting>>) =>
  (row.phone ? phoneLookupForms(row.phone).some((form) => existing.phones.has(form)) : false) || (row.email ? existing.emails.has(row.email) : false)

export type PreviewRow = { status: "ok" | "invalid" | "existing"; reason?: string; keys: string[]; dropped: number }

/** Checks a batch of rows without saving anything, so the review screen can show what would happen. */
export async function previewLeadImportChunk(input: unknown): Promise<ActionResult<PreviewRow[]>> {
  const context = await requireImporter()
  if (!context) return DENIED
  const parsed = recordsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Those rows could not be read. Try the file again" }
  const { organization } = context
  const defs = await listCustomFields(organization.id, "LEAD")
  const country = countryForTimeZone(organization.timezone)
  const checked = parsed.data.map((record) => checkRecord(record, defs, country))
  const existing = await findExisting(organization.id, checked.flatMap((row) => (row.ok ? [row] : [])))
  return {
    ok: true,
    data: checked.map((row): PreviewRow => {
      if (!row.ok) return { status: "invalid", reason: row.reason, keys: [], dropped: 0 }
      return { status: isExisting(row, existing) ? "existing" : "ok", keys: contactKeys(row.phone, row.email), dropped: row.dropped.length }
    }),
  }
}

const startSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  totalRows: z.number().int().min(1).max(MAX_IMPORT_ROWS),
  newDetails: z.array(z.object({ column: z.number().int().min(0).max(500), label: z.string().trim().min(1).max(60), type: z.enum(CUSTOM_FIELD_TYPES) })).max(20),
})

/** Opens an import and creates any new details the file's columns asked for. */
export async function startLeadImport(input: unknown): Promise<ActionResult<{ importId: string; newKeys: Record<number, string>; details: CustomFieldDef[] }>> {
  const context = await requireImporter()
  if (!context) return DENIED
  const parsed = startSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the file and try again" }
  const { organization, user } = context

  const newKeys: Record<number, string> = {}
  const details: CustomFieldDef[] = []
  for (const detail of parsed.data.newDetails) {
    const result = await createCustomerDetail({ label: detail.label, type: detail.type, options: [] })
    if (!result.ok || !result.data) return { ok: false, message: result.ok ? "Could not create a detail" : (result.message ?? "Could not create a detail") }
    newKeys[detail.column] = result.data.key
    details.push(result.data)
  }
  const row = await prisma.leadImport.create({
    data: { organizationId: organization.id, createdById: user.id, fileName: parsed.data.fileName, totalRows: parsed.data.totalRows },
    select: { id: true },
  })
  return { ok: true, data: { importId: row.id, newKeys, details } }
}

const chunkSchema = z.object({
  importId: z.string().min(1),
  records: recordsSchema,
  pipelineId: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  duplicates: z.enum(["skip", "import"]),
})

export type ChunkResult = { created: number; skipped: number; invalid: number; problems: RowProblem[] }

/** Checks and saves one batch. Customers already on file are skipped unless asked otherwise; repeats inside the file are skipped. */
export async function importLeadChunk(input: unknown): Promise<ActionResult<ChunkResult>> {
  const context = await requireImporter()
  if (!context) return DENIED
  const parsed = chunkSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Those rows could not be read. Try the file again" }
  const { organization } = context
  const { importId, records, pipelineId, assigneeId, duplicates } = parsed.data

  const run = await prisma.leadImport.findFirst({ where: { id: importId, organizationId: organization.id, status: "RUNNING" }, select: { id: true, fileName: true } })
  if (!run) return { ok: false, message: "This import is no longer running" }
  const [entry, assignee] = await Promise.all([
    pipelineId ? getEntryStageForPipeline(pipelineId).then(async (stage) => (stage && (await prisma.pipeline.count({ where: { id: pipelineId, organizationId: organization.id } })) ? stage : null)) : null,
    assigneeId
      ? prisma.membership.findFirst({ where: { organizationId: organization.id, userId: assigneeId, role: { in: ["TELECALLER", "MEMBER"] }, user: { active: true } }, select: { userId: true } })
      : null,
  ])
  if (pipelineId && !entry) return { ok: false, message: "Choose a pipeline that has a starting stage" }
  if (assigneeId && !assignee) return { ok: false, message: "Choose a valid team member" }

  const defs = await listCustomFields(organization.id, "LEAD")
  const country = countryForTimeZone(organization.timezone)
  const checked = records.map((record: ImportRecord) => checkRecord(record, defs, country))
  const existing = duplicates === "skip" ? await findExisting(organization.id, checked.flatMap((row) => (row.ok ? [row] : []))) : null

  const problems: RowProblem[] = []
  const seen = new Set<string>()
  const toCreate: Prisma.LeadCreateManyInput[] = []
  const notes: { leadId: string; body: string }[] = []
  const interestRows: { leadId: string; index: number; text: string }[] = []
  let skipped = 0
  let invalid = 0
  const now = new Date()

  checked.forEach((row, index) => {
    if (!row.ok) {
      invalid++
      problems.push({ index, reason: row.reason })
      return
    }
    const keys = contactKeys(row.phone, row.email)
    if (duplicates === "skip" && (keys.some((key) => seen.has(key)) || (existing && isExisting(row, existing)))) {
      skipped++
      problems.push({ index, reason: "Already a customer, skipped" })
      return
    }
    keys.forEach((key) => seen.add(key))
    const id = randomUUID()
    toCreate.push({
      id,
      organizationId: organization.id,
      sourceType: "IMPORT",
      sourceName: `Import: ${run.fileName}`.slice(0, 200),
      name: row.name,
      email: row.email,
      phone: row.phone,
      data: {},
      customValues: row.custom as Prisma.InputJsonObject,
      importId: run.id,
      receivedAt: now,
      ...(entry ? { pipelineId: entry.pipelineId, stageId: entry.id } : {}),
      ...(assignee ? { assignedToId: assignee.userId, assignedAt: now } : {}),
    })
    if (row.notes) notes.push({ leadId: id, body: row.notes })
    if (records[index].interest.trim()) interestRows.push({ leadId: id, index, text: records[index].interest })
  })

  await prisma.$transaction([
    prisma.lead.createMany({ data: toCreate }),
    ...(notes.length ? [prisma.leadNote.createMany({ data: notes.map((note) => ({ ...note, organizationId: organization.id, authorId: context.user.id })) })] : []),
    prisma.leadImport.update({ where: { id: run.id }, data: { createdCount: { increment: toCreate.length }, skippedCount: { increment: skipped }, invalidCount: { increment: invalid } } }),
  ])
  // Products named in the file are linked to the customers just added. A name that matches no product is reported, not guessed.
  if (interestRows.length) {
    const products = await prisma.product.findMany({ where: { organizationId: organization.id, deletedAt: null }, select: { id: true, name: true, variants: { where: { archivedAt: null }, select: { id: true, sku: true } } } })
    const byName = new Map(products.map((product) => [product.name.toLowerCase(), product]))
    const bySku = new Map(products.flatMap((product) => product.variants.flatMap((variant) => (variant.sku ? [[variant.sku.toLowerCase(), { product, variantId: variant.id }] as const] : []))))
    const links: Prisma.LeadInterestCreateManyInput[] = []
    for (const item of interestRows) {
      const chosen = new Map<string, Set<string>>()
      for (const token of parseInterestCell(item.text)) {
        const sku = bySku.get(token.toLowerCase())
        const product = byName.get(token.toLowerCase())
        if (sku) (chosen.get(sku.product.id) ?? chosen.set(sku.product.id, new Set()).get(sku.product.id)!).add(sku.variantId)
        else if (product) chosen.set(product.id, new Set())
        else problems.push({ index: item.index, reason: `Saved, but no product named "${token}" was found` })
      }
      for (const [productId, versions] of chosen) links.push({ organizationId: organization.id, leadId: item.leadId, productId, variantIds: [...versions], createdById: context.user.id })
    }
    if (links.length) await prisma.leadInterest.createMany({ data: links, skipDuplicates: true })
  }
  return { ok: true, data: { created: toCreate.length, skipped, invalid, problems } }
}

export async function finishLeadImport(importId: string): Promise<ActionResult> {
  const context = await requireImporter()
  if (!context) return DENIED
  const done = await prisma.leadImport.updateMany({ where: { id: importId, organizationId: context.organization.id, status: "RUNNING" }, data: { status: "DONE", finishedAt: new Date() } })
  if (done.count === 0) return { ok: false, message: "This import is not running" }
  revalidatePath("/dashboard/leads")
  revalidatePath("/dashboard/leads/import")
  revalidatePath("/dashboard")
  return { ok: true }
}

/**
 * Removes the customers an import added, as long as nobody has worked on them yet. A customer that already has a call,
 * message, meeting, quotation, payment or stage change is kept, because deleting it would erase real history.
 */
export async function undoLeadImport(importId: string): Promise<ActionResult<{ removed: number; kept: number }>> {
  const context = await requireImporter()
  if (!context) return DENIED
  const { organization } = context
  const run = await prisma.leadImport.findFirst({ where: { id: importId, organizationId: organization.id, status: { in: ["DONE", "RUNNING"] } }, select: { id: true } })
  if (!run) return { ok: false, message: "This import cannot be undone" }
  const untouched: Prisma.LeadWhereInput = {
    organizationId: organization.id,
    importId: run.id,
    callLogs: { none: {} },
    messages: { none: {} },
    meetings: { none: {} },
    quotations: { none: {} },
    payments: { none: {} },
    stageChanges: { none: {} },
    lastContactedAt: null,
  }
  const removed = await prisma.lead.deleteMany({ where: untouched })
  const kept = await prisma.lead.count({ where: { organizationId: organization.id, importId: run.id } })
  await prisma.leadImport.update({ where: { id: run.id }, data: { status: "UNDONE", undoneAt: new Date(), removedCount: removed.count } })
  revalidatePath("/dashboard/leads")
  revalidatePath("/dashboard/leads/import")
  revalidatePath("/dashboard")
  return { ok: true, data: { removed: removed.count, kept } }
}
