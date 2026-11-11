"use server"

import { z } from "zod"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import type { ActionResult } from "@/actions/auth"
import { COMPANY_TYPES } from "@/lib/company-types"
import { ensureDefaultPipeline } from "@/lib/pipeline"

const schema = z.object({
  name: z.string().trim().min(2, "Company name must be at least 2 characters").max(80),
  companyType: z.enum(COMPANY_TYPES),
  timezone: z.string().min(1, "Choose a time zone"),
})

export async function createOrganization(
  _prev: unknown,
  formData: FormData
): Promise<ActionResult> {
  const user = await requireUser()
  if (user.isSuperAdmin) return { ok: false, message: "Platform administrators cannot create a client workspace" }

  const parsed = schema.safeParse({
    name: formData.get("name"),
    companyType: formData.get("companyType"),
    timezone: formData.get("timezone"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const { name, companyType, timezone } = parsed.data

  // A workspace starts on the Basic plan, pinned to its newest version.
  const basic = await prisma.planDefinition.findUnique({ where: { key: "BASIC" }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } })
  await prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: { name, companyType, timezone, planDefinitionId: basic?.id ?? null, planVersionId: basic?.versions[0]?.id ?? null },
    })
    await tx.membership.create({
      data: { userId: user.id, organizationId: organization.id, role: "OWNER" },
    })
    await ensureDefaultPipeline(tx, organization.id)
  })

  redirect("/dashboard")
}
