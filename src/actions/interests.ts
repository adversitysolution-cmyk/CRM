"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { interestChoicesSchema, MAX_INTERESTS_PER_LEAD } from "@/lib/interest"
import { replaceLeadInterests } from "@/lib/interest-service"
import type { ActionResult } from "@/actions/auth"

/** Sets the products a customer asked about. Owners and admins only for now. */
export async function saveLeadInterests(leadId: string, input: unknown): Promise<ActionResult<{ count: number }>> {
  const { organization, user, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can change this" }
  const parsed = interestChoicesSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: `Choose up to ${MAX_INTERESTS_PER_LEAD} products` }
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId: organization.id }, select: { id: true } })
  if (!lead) return { ok: false, message: "Customer not found" }
  const count = await replaceLeadInterests({ organizationId: organization.id, leadId, userId: user.id, choices: parsed.data })
  revalidatePath(`/dashboard/calls/${leadId}`)
  revalidatePath("/dashboard/products")
  revalidatePath("/dashboard/leads")
  return { ok: true, data: { count } }
}
