"use server"

import { revalidatePath } from "next/cache"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { customFieldInputSchema, MAX_CUSTOM_FIELDS, parseOptions, uniqueFieldKey, type CustomFieldDef } from "@/lib/custom-fields"
import type { ActionResult } from "@/actions/auth"

/** Creates an extra detail for customers. Owners and admins only, because it changes what everyone sees. */
export async function createCustomerDetail(input: unknown): Promise<ActionResult<CustomFieldDef>> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN")
    return { ok: false, message: "Only owners and admins can add a new detail" }
  const parsed = customFieldInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the detail and try again" }

  // A second request may take the same key between the read and the insert; the unique index decides, so try again.
  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await prisma.customField.findMany({
      where: { organizationId: organization.id, entity: "LEAD" },
      select: { key: true, position: true, archivedAt: true, label: true },
    })
    if (existing.filter((field) => !field.archivedAt).length >= MAX_CUSTOM_FIELDS)
      return { ok: false, message: `You can have up to ${MAX_CUSTOM_FIELDS} extra details` }
    const label = parsed.data.label
    if (existing.some((field) => !field.archivedAt && field.label.toLowerCase() === label.toLowerCase()))
      return { ok: false, message: "There is already a detail with this name" }
    try {
      const row = await prisma.customField.create({
        data: {
          organizationId: organization.id,
          entity: "LEAD",
          key: uniqueFieldKey(label, existing.map((field) => field.key)),
          label,
          type: parsed.data.type,
          options: parsed.data.options,
          position: existing.reduce((max, field) => Math.max(max, field.position), -1) + 1,
        },
      })
      revalidatePath("/dashboard/leads")
      return { ok: true, data: { id: row.id, key: row.key, label: row.label, type: row.type, options: parseOptions(row.options) } }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue
      throw error
    }
  }
  return { ok: false, message: "Could not save the detail. Try again" }
}
