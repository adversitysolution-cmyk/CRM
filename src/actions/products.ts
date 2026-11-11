"use server"

import { revalidatePath } from "next/cache"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { customFieldInputSchema } from "@/lib/custom-fields"
import { checkSpecs, checkVariants, cleanProductUrl, MAX_PRODUCT_IMAGES, parseWholeNumber, productInputSchema, type ProductFieldDef } from "@/lib/product"
import { addProductField } from "@/lib/product-fields"
import { listProductFields } from "@/lib/queries/products"
import { ImageError } from "@/lib/storage/image"
import { deleteStoredFile, saveImage } from "@/lib/stored-files"
import { maybeCreatePriceDropAlert } from "@/lib/stock-alerts"
import type { ActionResult } from "@/actions/auth"

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can manage products" }

export async function createProductType(name: unknown): Promise<ActionResult<{ id: string; name: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = z.string().trim().min(1, "Give the type a name").max(60, "Keep the name under 60 characters").safeParse(name)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message }
  const existing = await prisma.productType.findFirst({ where: { organizationId: context.organization.id, name: { equals: parsed.data, mode: "insensitive" } }, select: { id: true, name: true } })
  if (existing) return { ok: true, data: existing }
  const created = await prisma.productType.create({ data: { organizationId: context.organization.id, name: parsed.data }, select: { id: true, name: true } })
  return { ok: true, data: created }
}

const fieldSchema = z.object({ typeId: z.string().min(1), variantOption: z.boolean() })

/**
 * Adds a detail (Chip, Screen size) or an option (RAM, Colour) to a product type. Options that differ between versions are
 * typed in as text, with earlier answers offered as suggestions, so a company never has to pre-list every size.
 */
export async function createProductField(input: unknown): Promise<ActionResult<ProductFieldDef>> {
  const context = await requireManager()
  if (!context) return DENIED
  const { organization } = context
  const meta = fieldSchema.safeParse(input)
  const base = customFieldInputSchema.safeParse(meta.success && (input as { variantOption: boolean }).variantOption ? { ...(input as object), type: "TEXT", options: [] } : input)
  if (!meta.success || !base.success) return { ok: false, message: base.success ? "Choose a product type first" : (base.error.issues[0]?.message ?? "Check the detail and try again") }
  const type = await prisma.productType.findFirst({ where: { id: meta.data.typeId, organizationId: organization.id }, select: { id: true } })
  if (!type) return { ok: false, message: "That product type was not found" }

  const added = await addProductField(organization.id, { typeId: type.id, label: base.data.label, type: base.data.type, options: base.data.options, variantOption: meta.data.variantOption })
  return added.ok ? { ok: true, data: added.field } : { ok: false, message: added.message }
}

/**
 * Removes a detail or option from a product type, for example one added by mistake. It is hidden rather than erased, so
 * answers already saved are not lost, and it disappears from every product of that type.
 */
export async function archiveProductField(fieldId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.customField.updateMany({ where: { id: fieldId, organizationId: context.organization.id, entity: "PRODUCT", archivedAt: null }, data: { archivedAt: new Date() } })
  if (done.count === 0) return { ok: false, message: "That detail was not found" }
  revalidatePath("/dashboard/products")
  return { ok: true }
}

/** Creates or updates a product with all of its versions in one go. */
export async function saveProduct(input: unknown): Promise<ActionResult<{ id: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const { organization } = context
  const parsed = productInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the product and try again" }
  const data = parsed.data

  const url = cleanProductUrl(data.productUrl)
  if (!url.ok) return { ok: false, message: "The product page link must start with http:// or https://" }

  const warranty = parseWholeNumber(data.warrantyMonths, 120)
  if (warranty === null) return { ok: false, message: "Enter the warranty as a whole number of months, up to 120" }

  const type = data.typeId ? await prisma.productType.findFirst({ where: { id: data.typeId, organizationId: organization.id }, select: { id: true } }) : null
  if (data.typeId && !type) return { ok: false, message: "That product type was not found" }
  const fields = (await listProductFields(organization.id)).filter((field) => field.productTypeId === (type?.id ?? "__none__"))
  const specs = checkSpecs(fields.filter((field) => !field.variantOption), data.specValues)
  if (!specs.ok) return { ok: false, message: specs.message }
  const variants = checkVariants(data.variants, fields.filter((field) => field.variantOption))
  if (!variants.ok) return { ok: false, message: variants.message }

  const lowStockAt = parseWholeNumber(data.lowStockAt, 100_000)
  if (lowStockAt === null) return { ok: false, message: "The low stock warning must be a whole number" }

  const existing = data.id ? await prisma.product.findFirst({ where: { id: data.id, organizationId: organization.id, deletedAt: null }, select: { id: true, variants: { where: { archivedAt: null }, select: { id: true, label: true, stockOnHand: true, price: true } } } }) : null
  if (data.id && !existing) return { ok: false, message: "Product not found" }

  // A version that still has stock cannot just disappear, or those items would vanish from the count.
  if (existing) {
    const kept = new Set(variants.variants.flatMap((variant) => (variant.id ? [variant.id] : [])))
    const stuck = existing.variants.find((variant) => !kept.has(variant.id) && variant.stockOnHand > 0)
    if (stuck) return { ok: false, message: `${stuck.label || "A version"} still has ${stuck.stockOnHand} in stock. Take them out (Sold or Damaged) before removing it` }
  }

  const productData = { lowStockAt, name: data.name, typeId: type?.id ?? null, description: data.description || null, productUrl: url.url, warrantyMonths: warranty || null, specValues: specs.values as Prisma.InputJsonObject }
  const id = await prisma.$transaction(async (tx) => {
    const product = existing
      ? await tx.product.update({ where: { id: existing.id }, data: productData, select: { id: true } })
      : await tx.product.create({ data: { ...productData, organizationId: organization.id }, select: { id: true } })
    const keep = new Set(variants.variants.flatMap((variant) => (variant.id && existing?.variants.some((row) => row.id === variant.id) ? [variant.id] : [])))
    // A version taken off the list is archived rather than deleted, so its stock history stays.
    if (existing) await tx.productVariant.updateMany({ where: { productId: product.id, archivedAt: null, id: { notIn: [...keep] } }, data: { archivedAt: new Date() } })
    for (const [position, variant] of variants.variants.entries()) {
      const values = { label: variant.label, optionValues: variant.optionValues, sku: variant.sku, price: variant.price, costPrice: variant.cost, position }
      if (variant.id && keep.has(variant.id)) await tx.productVariant.update({ where: { id: variant.id }, data: values })
      else {
        const created = await tx.productVariant.create({ data: { ...values, stockOnHand: variant.openingStock, productId: product.id }, select: { id: true } })
        if (variant.openingStock > 0)
          await tx.stockMovement.create({ data: { organizationId: organization.id, productId: product.id, variantId: created.id, delta: variant.openingStock, quantityAfter: variant.openingStock, reason: "OPENING", note: "Stock when added", createdById: context.user.id } })
      }
    }
    return product.id
  })
  // A version that got cheaper may be worth telling the people who asked about it. A problem here never undoes the save.
  if (existing) {
    for (const variant of variants.variants) {
      const before = variant.id ? existing.variants.find((row) => row.id === variant.id) : undefined
      if (!before || before.price === null || variant.price === null || variant.price >= Number(before.price)) continue
      try {
        await maybeCreatePriceDropAlert({ organizationId: organization.id, variantId: before.id, oldPrice: Number(before.price), newPrice: variant.price, userId: context.user.id, timeZone: organization.timezone })
      } catch (error) {
        console.error(JSON.stringify({ event: "price_drop_alert_failed", variantId: before.id, error: error instanceof Error ? error.message : "unknown" }))
      }
    }
  }
  revalidatePath("/dashboard/products")
  return { ok: true, data: { id } }
}

export async function setProductStatus(productId: string, status: "ACTIVE" | "PAUSED"): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.product.updateMany({ where: { id: productId, organizationId: context.organization.id, deletedAt: null }, data: { status } })
  if (done.count === 0) return { ok: false, message: "Product not found" }
  revalidatePath("/dashboard/products")
  return { ok: true }
}

/** Removes a product from the lists. The record is kept so anything that refers to it (interest, stock history) stays intact. */
export async function deleteProduct(productId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const done = await prisma.product.updateMany({ where: { id: productId, organizationId: context.organization.id, deletedAt: null }, data: { deletedAt: new Date() } })
  if (done.count === 0) return { ok: false, message: "Product not found" }
  revalidatePath("/dashboard/products")
  return { ok: true }
}

export async function addProductImage(productId: string, form: FormData): Promise<ActionResult<{ fileId: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const { organization } = context
  const product = await prisma.product.findFirst({ where: { id: productId, organizationId: organization.id, deletedAt: null }, select: { id: true, images: { select: { position: true } } } })
  if (!product) return { ok: false, message: "Product not found" }
  if (product.images.length >= MAX_PRODUCT_IMAGES) return { ok: false, message: `A product can have up to ${MAX_PRODUCT_IMAGES} photos` }
  const file = form.get("image")
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a photo" }
  let stored
  try {
    stored = await saveImage(organization.id, Buffer.from(await file.arrayBuffer()))
  } catch (error) {
    if (error instanceof ImageError) return { ok: false, message: error.message }
    throw error
  }
  await prisma.productImage.create({ data: { productId: product.id, fileId: stored.id, position: product.images.reduce((max, image) => Math.max(max, image.position), -1) + 1 } })
  revalidatePath(`/dashboard/products/${productId}`)
  revalidatePath("/dashboard/products")
  return { ok: true, data: { fileId: stored.id } }
}

export async function removeProductImage(imageId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const image = await prisma.productImage.findFirst({ where: { id: imageId, product: { organizationId: context.organization.id } }, select: { fileId: true, productId: true } })
  if (!image) return { ok: false, message: "Photo not found" }
  await deleteStoredFile(image.fileId) // the image row goes with the file
  revalidatePath(`/dashboard/products/${image.productId}`)
  revalidatePath("/dashboard/products")
  return { ok: true }
}

/** Makes a photo the first one, which is the one shown in lists and emails. */
export async function makePrimaryProductImage(imageId: string): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const image = await prisma.productImage.findFirst({ where: { id: imageId, product: { organizationId: context.organization.id } }, select: { productId: true } })
  if (!image) return { ok: false, message: "Photo not found" }
  const all = await prisma.productImage.findMany({ where: { productId: image.productId }, orderBy: { position: "asc" }, select: { id: true } })
  const ordered = [imageId, ...all.map((row) => row.id).filter((id) => id !== imageId)]
  await prisma.$transaction(ordered.map((id, position) => prisma.productImage.update({ where: { id }, data: { position } })))
  revalidatePath(`/dashboard/products/${image.productId}`)
  revalidatePath("/dashboard/products")
  return { ok: true }
}

const labelSchema = z.object({
  singular: z.string().trim().min(1, "Enter the singular name").max(30),
  plural: z.string().trim().min(1, "Enter the plural name").max(30),
})

/** What this company calls what it sells, e.g. Course / Courses. Shown in the menu and on these pages. */
export async function renameProductLabel(input: unknown): Promise<ActionResult> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = labelSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message }
  await prisma.organization.update({ where: { id: context.organization.id }, data: { productLabelSingular: parsed.data.singular, productLabelPlural: parsed.data.plural } })
  revalidatePath("/dashboard", "layout")
  return { ok: true }
}
