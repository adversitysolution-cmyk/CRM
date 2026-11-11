"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { stageAllows } from "@/lib/stage"
import { entitlementsOf } from "@/lib/plan-service"
import type { ActionResult } from "@/actions/auth"

/** Same "who may work this lead" rule as logCall/sendEmailToLead. */
async function getOwnedLead(organizationId: string, leadId: string, userId: string, role: string) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId },
    include: { pipelineStage: true },
  })
  if (!lead) return null
  const canManageAll = role === "OWNER" || role === "ADMIN"
  if (!canManageAll && lead.assignedToId !== userId) return null
  return lead
}

const PAYMENT_METHODS = ["CASH", "CARD", "BANK_TRANSFER", "UPI", "OTHER"] as const

const createPaymentSchema = z.object({
  leadId: z.string().min(1),
  amount: z.coerce.number().positive("Enter an amount greater than 0").max(99_999_999),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(2000).optional(),
  receivedAt: z.string().optional(),
})

export async function createPayment(input: z.input<typeof createPaymentSchema>): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()

  const parsed = createPaymentSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid payment" }

  const lead = await getOwnedLead(organization.id, parsed.data.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Lead not found or not assigned to you" }
  if (!stageAllows(lead.pipelineStage, "PAYMENT", entitlementsOf(organization))) {
    return { ok: false, message: "Payments aren't enabled for this lead's current stage" }
  }

  const receivedAt = parsed.data.receivedAt ? new Date(parsed.data.receivedAt) : new Date()
  if (Number.isNaN(receivedAt.getTime())) return { ok: false, message: "Invalid date" }

  await prisma.payment.create({
    data: {
      organizationId: organization.id,
      leadId: lead.id,
      amount: parsed.data.amount,
      method: parsed.data.method,
      reference: parsed.data.reference || null,
      notes: parsed.data.notes || null,
      receivedAt,
      recordedById: user.id,
    },
  })

  revalidatePath(`/dashboard/calls/${lead.id}`)
  return { ok: true }
}
