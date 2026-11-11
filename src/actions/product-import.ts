"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { CUSTOM_FIELD_TYPES } from "@/lib/custom-fields"
import { checkProductRecord, MAX_PRODUCT_IMPORT_ROWS, PRODUCT_IMPORT_CHUNK } from "@/lib/product-import"
import { applyPlan, newContext, planRow } from "@/lib/product-import-service"
import type { ActionResult } from "@/actions/auth"

async function requireImporter() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can import products" }

const text = z.string().max(2000)
const recordSchema = z.object({
  name: text, type: text, description: text, url: text, price: text, sku: text, stock: text, lowStock: text,
  options: z.record(z.string().max(60), text),
  details: z.record(z.string().max(60), text),
})
const settingsSchema = z.object({
  action: z.enum(["add", "update", "both"]),
  matchBy: z.enum(["sku", "name"]),
  stockMode: z.enum(["set", "add"]),
  keepBlanks: z.boolean(),
  fixedType: z.string().trim().max(60).nullable(),
  detailKinds: z.record(z.string().max(60), z.enum(CUSTOM_FIELD_TYPES)),
})
const recordsSchema = z.array(recordSchema).max(PRODUCT_IMPORT_CHUNK)

export type ProductPreviewRow = { status: "new" | "version" | "update" | "skip" | "invalid"; reason?: string; key: string | null; stock: boolean }

/** Checks a batch of rows without saving anything, so the review screen can say what will happen. */
export async function previewProductImportChunk(input: unknown): Promise<ActionResult<ProductPreviewRow[]>> {
  const context = await requireImporter()
  if (!context) return DENIED
  const parsed = z.object({ settings: settingsSchema, records: recordsSchema }).safeParse(input)
  if (!parsed.success) return { ok: false, message: "Those rows could not be read. Try the file again" }
  const ctx = newContext({ organizationId: context.organization.id, userId: context.user.id, fileName: "preview", settings: parsed.data.settings })
  const rows: ProductPreviewRow[] = []
  for (const record of parsed.data.records) {
    const checked = checkProductRecord(record)
    if (!checked.ok) {
      rows.push({ status: "invalid", reason: checked.reason, key: null, stock: false })
      continue
    }
    const plan = await planRow(ctx, checked)
    if (plan.kind === "invalid") rows.push({ status: "invalid", reason: plan.reason, key: null, stock: false })
    else if (plan.kind === "skip") rows.push({ status: "skip", reason: plan.reason, key: plan.key, stock: false })
    else rows.push({ status: plan.mode === "update" ? "update" : plan.newProduct ? "new" : "version", key: plan.key, stock: checked.stock !== null })
  }
  return { ok: true, data: rows }
}

const startSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  totalRows: z.number().int().min(1).max(MAX_PRODUCT_IMPORT_ROWS),
  settings: settingsSchema,
})

export async function startProductImport(input: unknown): Promise<ActionResult<{ importId: string }>> {
  const context = await requireImporter()
  if (!context) return DENIED
  const parsed = startSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the file and try again" }
  const { settings } = parsed.data
  const run = await prisma.productImport.create({
    data: {
      organizationId: context.organization.id,
      createdById: context.user.id,
      fileName: parsed.data.fileName,
      action: settings.action,
      matchBy: settings.matchBy,
      stockMode: settings.stockMode,
      totalRows: parsed.data.totalRows,
    },
    select: { id: true },
  })
  return { ok: true, data: { importId: run.id } }
}

export type ProductChunkResult = {
  productsCreated: number
  versionsCreated: number
  versionsUpdated: number
  stockChanges: number
  skipped: number
  invalid: number
  problems: { index: number; reason: string }[]
}

/** Saves one batch of rows. Each row is checked again here; the screen's preview is only a guide. */
export async function importProductChunk(input: unknown): Promise<ActionResult<ProductChunkResult>> {
  const context = await requireImporter()
  if (!context) return DENIED
  const parsed = z.object({ importId: z.string().min(1), settings: settingsSchema, records: recordsSchema }).safeParse(input)
  if (!parsed.success) return { ok: false, message: "Those rows could not be read. Try the file again" }
  const run = await prisma.productImport.findFirst({ where: { id: parsed.data.importId, organizationId: context.organization.id, status: "RUNNING" }, select: { id: true, fileName: true } })
  if (!run) return { ok: false, message: "This import is no longer running" }

  const ctx = newContext({ organizationId: context.organization.id, userId: context.user.id, fileName: run.fileName, settings: parsed.data.settings })
  const result: ProductChunkResult = { productsCreated: 0, versionsCreated: 0, versionsUpdated: 0, stockChanges: 0, skipped: 0, invalid: 0, problems: [] }
  for (const [index, record] of parsed.data.records.entries()) {
    const checked = checkProductRecord(record)
    if (!checked.ok) {
      result.invalid++
      result.problems.push({ index, reason: checked.reason })
      continue
    }
    try {
      const plan = await planRow(ctx, checked)
      if (plan.kind === "invalid") {
        result.invalid++
        result.problems.push({ index, reason: plan.reason })
      } else if (plan.kind === "skip") {
        result.skipped++
        result.problems.push({ index, reason: plan.reason })
      } else {
        const outcome = await applyPlan(ctx, checked, plan)
        if ("error" in outcome) {
          result.invalid++
          result.problems.push({ index, reason: outcome.error })
          continue
        }
        if (outcome.productCreated) result.productsCreated++
        if (outcome.versionCreated) result.versionsCreated++
        if (outcome.versionUpdated) result.versionsUpdated++
        if (outcome.stockChanged) result.stockChanges++
        for (const warning of outcome.warnings) result.problems.push({ index, reason: `Saved, but: ${warning}` })
      }
    } catch {
      result.invalid++
      result.problems.push({ index, reason: "Could not save this row" })
    }
  }
  await prisma.productImport.update({
    where: { id: run.id },
    data: {
      productsCreated: { increment: result.productsCreated },
      versionsCreated: { increment: result.versionsCreated },
      versionsUpdated: { increment: result.versionsUpdated },
      stockChanges: { increment: result.stockChanges },
      skippedCount: { increment: result.skipped },
      invalidCount: { increment: result.invalid },
    },
  })
  return { ok: true, data: result }
}

export async function finishProductImport(importId: string): Promise<ActionResult> {
  const context = await requireImporter()
  if (!context) return DENIED
  const done = await prisma.productImport.updateMany({ where: { id: importId, organizationId: context.organization.id, status: "RUNNING" }, data: { status: "DONE", finishedAt: new Date() } })
  if (done.count === 0) return { ok: false, message: "This import is not running" }
  revalidatePath("/dashboard/products")
  revalidatePath("/dashboard/products/import")
  return { ok: true }
}
