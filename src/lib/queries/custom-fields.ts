import "server-only"
import type { CustomFieldEntity } from "@prisma/client"
import { prisma } from "@/lib/db"
import { parseOptions, type CustomFieldDef } from "@/lib/custom-fields"

export async function listCustomFields(
  organizationId: string,
  entity: CustomFieldEntity,
  { includeArchived = false }: { includeArchived?: boolean } = {},
): Promise<CustomFieldDef[]> {
  const rows = await prisma.customField.findMany({
    where: { organizationId, entity, ...(includeArchived ? {} : { archivedAt: null }) },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  })
  return rows.map((row) => ({ id: row.id, key: row.key, label: row.label, type: row.type, options: parseOptions(row.options) }))
}
