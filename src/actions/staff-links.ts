"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import type { ActionResult } from "@/actions/auth"

/** Whether a form shows an optional Staff ID box, so a salesperson can give their code to a customer who fills it in. Owners and admins only. */
export async function setFormAsksStaffId(formId: string, on: boolean): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can change this" }
  const done = await prisma.leadForm.updateMany({ where: { id: formId, organizationId: organization.id, deletedAt: null }, data: { askStaffId: on === true } })
  if (done.count === 0) return { ok: false, message: "Form not found" }
  revalidatePath("/dashboard/walk-ins")
  revalidatePath(`/f/${formId}`)
  return { ok: true }
}
