"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import type { ActionResult } from "@/actions/auth"

export type CreateTeamResult = ActionResult<{ id: string; name: string }>

export async function createTeam(_previous: unknown, formData: FormData): Promise<CreateTeamResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can create teams" }
  const parsed = z.string().trim().min(2, "Team name is required").max(80).safeParse(formData.get("name"))
  if (!parsed.success) return { ok: false, fieldErrors: { name: [parsed.error.issues[0].message] } }
  const existing = await prisma.team.findFirst({ where: { organizationId: organization.id, name: { equals: parsed.data, mode: "insensitive" } } })
  if (existing) return { ok: false, fieldErrors: { name: ["A team with this name already exists"] } }
  const team = await prisma.team.create({ data: { organizationId: organization.id, name: parsed.data } })
  revalidatePath("/dashboard/settings/telecallers")
  revalidatePath("/dashboard/pipelines")
  return { ok: true, data: { id: team.id, name: team.name } }
}
