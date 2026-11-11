"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { stageAllows } from "@/lib/stage"
import { entitlementsOf } from "@/lib/plan-service"
import { renderQuotationPdf } from "@/lib/pdf/quotation-pdf"
import { sendLeadEmail } from "@/lib/mailer"
import type { ActionResult } from "@/actions/auth"
import type { QuotationStatus } from "@prisma/client"

/** Same "who may work this lead" rule as logCall/sendEmailToLead: the assigned telecaller, or an org manager. */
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

const lineSchema = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.coerce.number().int().min(1).max(100000),
  unitPrice: z.coerce.number().min(0).max(99_999_999),
})

const createQuotationSchema = z.object({
  leadId: z.string().min(1),
  lines: z.array(lineSchema).min(1, "Add at least one line item"),
  taxRate: z.coerce.number().min(0).max(100).optional(),
  discount: z.coerce.number().min(0).max(99_999_999).optional(),
  notes: z.string().trim().max(2000).optional(),
})

export type CreateQuotationResult = ActionResult<{ id: string }>

export async function createQuotation(input: z.input<typeof createQuotationSchema>): Promise<CreateQuotationResult> {
  const { organization, user, membership } = await requireOrg()

  const parsed = createQuotationSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid quotation" }

  const lead = await getOwnedLead(organization.id, parsed.data.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Lead not found or not assigned to you" }
  if (!stageAllows(lead.pipelineStage, "QUOTATION", entitlementsOf(organization))) {
    return { ok: false, message: "Quotations aren't enabled for this lead's current stage" }
  }

  const quotation = await prisma.$transaction(async (tx) => {
    const count = await tx.quotation.count({ where: { organizationId: organization.id } })
    const number = `Q-${String(count + 1).padStart(4, "0")}`
    return tx.quotation.create({
      data: {
        organizationId: organization.id,
        leadId: lead.id,
        number,
        taxRate: parsed.data.taxRate ?? null,
        discount: parsed.data.discount ?? null,
        notes: parsed.data.notes ?? null,
        createdById: user.id,
        lines: {
          create: parsed.data.lines.map((line, position) => ({
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            position,
          })),
        },
      },
    })
  })

  revalidatePath(`/dashboard/calls/${lead.id}`)
  return { ok: true, data: { id: quotation.id } }
}

export async function deleteQuotation(quotationId: string): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg()

  const quotation = await prisma.quotation.findFirst({ where: { id: quotationId, organizationId: organization.id } })
  if (!quotation) return { ok: false, message: "Quotation not found" }
  if (quotation.status !== "DRAFT") return { ok: false, message: "Only a draft quotation can be deleted" }

  const lead = await getOwnedLead(organization.id, quotation.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Not authorized" }

  await prisma.quotation.delete({ where: { id: quotation.id } })

  revalidatePath(`/dashboard/calls/${quotation.leadId}`)
  return { ok: true }
}

async function loadQuotationForPdf(organizationId: string, quotationId: string) {
  const quotation = await prisma.quotation.findFirst({
    where: { id: quotationId, organizationId },
    include: {
      lines: { orderBy: { position: "asc" } },
      lead: { select: { name: true, email: true, phone: true } },
      organization: { select: { name: true, quotationTermsText: true, quotationValidityDays: true } },
    },
  })
  if (!quotation) return null

  return {
    quotation,
    pdfData: {
      number: quotation.number,
      organizationName: quotation.organization.name,
      createdAt: quotation.createdAt,
      validUntil: new Date(quotation.createdAt.getTime() + quotation.organization.quotationValidityDays * 24 * 60 * 60 * 1000),
      termsText: quotation.organization.quotationTermsText,
      leadName: quotation.lead.name,
      leadEmail: quotation.lead.email,
      leadPhone: quotation.lead.phone,
      lines: quotation.lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: Number(l.unitPrice) })),
      taxRate: quotation.taxRate ? Number(quotation.taxRate) : null,
      discount: quotation.discount ? Number(quotation.discount) : null,
      notes: quotation.notes,
    },
  }
}

export type SendQuotationResult = ActionResult<{ status: "SENT" | "QUEUED"; providerMessage?: string }>

export async function sendQuotationEmail(quotationId: string): Promise<SendQuotationResult> {
  const { organization, user, membership } = await requireOrg()

  const loaded = await loadQuotationForPdf(organization.id, quotationId)
  if (!loaded) return { ok: false, message: "Quotation not found" }
  const { quotation } = loaded

  const lead = await getOwnedLead(organization.id, quotation.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Not authorized" }
  if (!lead.email) return { ok: false, message: "This lead has no email on file" }

  const pdfBuffer = await renderQuotationPdf(loaded.pdfData)
  const subject = `Quotation ${quotation.number} from ${loaded.pdfData.organizationName}`
  const body = `Hi${lead.name ? ` ${lead.name}` : ""},\n\nPlease find attached quotation ${quotation.number}.\n\n${quotation.notes ?? ""}`.trim()

  const result = await sendLeadEmail({
    to: lead.email,
    subject,
    body,
    attachments: [{ filename: `${quotation.number}.pdf`, content: pdfBuffer, contentType: "application/pdf" }],
  })

  await prisma.$transaction([
    prisma.leadMessage.create({
      data: {
        leadId: lead.id,
        organizationId: organization.id,
        sentById: user.id,
        channel: "EMAIL",
        status: result.ok ? "SENT" : "QUEUED",
        subject,
        body,
        providerError: result.ok ? null : result.message,
      },
    }),
    ...(result.ok
      ? [prisma.quotation.update({ where: { id: quotation.id }, data: { status: "SENT" as const, sentAt: new Date() } })]
      : []),
  ])

  revalidatePath(`/dashboard/calls/${lead.id}`)
  return {
    ok: true,
    data: { status: result.ok ? "SENT" : "QUEUED", providerMessage: result.ok ? undefined : result.message },
  }
}

const VALID_TRANSITIONS: Record<QuotationStatus, QuotationStatus[]> = {
  DRAFT: [],
  SENT: ["NEGOTIATION", "APPROVED", "DECLINED"],
  NEGOTIATION: ["APPROVED", "DECLINED"],
  APPROVED: [],
  DECLINED: [],
}

const setStatusSchema = z.object({
  quotationId: z.string().min(1),
  status: z.enum(["NEGOTIATION", "APPROVED", "DECLINED"]),
  followUpAt: z.string().optional(),
})

export type SetQuotationStatusResult = ActionResult<{ status: QuotationStatus }>

/**
 * Moves a quotation through Sent → Negotiation → Approved/Declined (never
 * reopened once Approved/Declined — a changed-their-mind lead gets a new
 * quotation). Every transition is logged to QuotationStatusChange, so the
 * quotation panel can show a full history, not just the current status.
 * Declining requires a follow-up date — a "no" schedules the next attempt
 * on this lead rather than going silent.
 */
export async function setQuotationStatus(input: z.input<typeof setStatusSchema>): Promise<SetQuotationStatusResult> {
  const { organization, user, membership } = await requireOrg()

  const parsed = setStatusSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Invalid request" }

  const quotation = await prisma.quotation.findFirst({ where: { id: parsed.data.quotationId, organizationId: organization.id } })
  if (!quotation) return { ok: false, message: "Quotation not found" }

  const lead = await getOwnedLead(organization.id, quotation.leadId, user.id, membership.role)
  if (!lead) return { ok: false, message: "Not authorized" }

  if (!VALID_TRANSITIONS[quotation.status].includes(parsed.data.status)) {
    return { ok: false, message: `A ${quotation.status.toLowerCase()} quotation can't move to ${parsed.data.status.toLowerCase()}` }
  }

  let followUpAt: Date | null = null
  if (parsed.data.status === "DECLINED") {
    if (!parsed.data.followUpAt) return { ok: false, message: "Pick a follow-up date so this lead doesn't go silent" }
    followUpAt = new Date(parsed.data.followUpAt)
    if (Number.isNaN(followUpAt.getTime())) return { ok: false, message: "Invalid follow-up date" }
  }

  await prisma.$transaction([
    prisma.quotation.update({ where: { id: quotation.id }, data: { status: parsed.data.status } }),
    prisma.quotationStatusChange.create({
      data: { quotationId: quotation.id, fromStatus: quotation.status, toStatus: parsed.data.status, changedById: user.id },
    }),
    ...(followUpAt ? [prisma.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: followUpAt } })] : []),
  ])

  revalidatePath(`/dashboard/calls/${lead.id}`)
  return { ok: true, data: { status: parsed.data.status } }
}
