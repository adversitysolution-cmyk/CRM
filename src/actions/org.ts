"use server"

import { z } from "zod"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import type { ActionResult } from "@/actions/auth"

export const COMPANY_TYPES = [
  "Real estate",
  "Education",
  "Healthcare",
  "E-commerce",
  "Marketing agency",
  "Software / SaaS",
  "Finance and insurance",
  "Travel",
  "Automotive",
  "Other",
] as const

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

  const parsed = schema.safeParse({
    name: formData.get("name"),
    companyType: formData.get("companyType"),
    timezone: formData.get("timezone"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const { name, companyType, timezone } = parsed.data

  await prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: { name, companyType, timezone },
    })
    await tx.membership.create({
      data: { userId: user.id, organizationId: organization.id, role: "OWNER" },
    })
  })

  redirect("/dashboard")
}
