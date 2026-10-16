import "server-only"
import { Prisma, type CustomFieldType } from "@prisma/client"
import { prisma } from "@/lib/db"
import { parseOptions, uniqueFieldKey } from "@/lib/custom-fields"
import { MAX_FIELDS_PER_TYPE, type ProductFieldDef } from "@/lib/product"

export type AddFieldResult = { ok: true; field: ProductFieldDef } | { ok: false; message: string }

/**
 * Adds a detail or option to a product type. A second request may take the same key between the read and the insert,
 * so the unique index decides and this tries again. Used by the product form and by file imports.
 */
export async function addProductField(
  organizationId: string,
  input: { typeId: string; label: string; type: CustomFieldType; options: string[]; variantOption: boolean },
): Promise<AddFieldResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await prisma.customField.findMany({
      where: { organizationId, entity: "PRODUCT" },
      select: { key: true, label: true, position: true, productTypeId: true, archivedAt: true },
    })
    const mine = existing.filter((field) => field.productTypeId === input.typeId && !field.archivedAt)
    if (mine.length >= MAX_FIELDS_PER_TYPE) return { ok: false, message: `A product type can have up to ${MAX_FIELDS_PER_TYPE} details and options` }
    if (mine.some((field) => field.label.toLowerCase() === input.label.toLowerCase())) return { ok: false, message: "This type already has one with this name" }
    try {
      const row = await prisma.customField.create({
        data: {
          organizationId,
          entity: "PRODUCT",
          productTypeId: input.typeId,
          variantOption: input.variantOption,
          key: uniqueFieldKey(input.label, existing.map((field) => field.key)),
          label: input.label,
          type: input.type,
          options: input.options,
          position: existing.reduce((max, field) => Math.max(max, field.position), -1) + 1,
        },
      })
      return { ok: true, field: { id: row.id, key: row.key, label: row.label, type: row.type, options: parseOptions(row.options), variantOption: row.variantOption, productTypeId: row.productTypeId } }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue
      throw error
    }
  }
  return { ok: false, message: "Could not save. Try again" }
}
