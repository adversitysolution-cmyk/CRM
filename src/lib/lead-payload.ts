import "server-only"
import { prisma } from "@/lib/db"
import { isLeadQualified } from "@/lib/qualification"

/**
 * The shared shape of "what a lead looks like to the outside world" — used
 * by both the lead.converted webhook and the GET /v1/leads/:id pull
 * endpoint so the two can never drift into different views of the same
 * lead. Scoped to a single org; callers must already have verified the
 * lead belongs to organizationId before trusting the result.
 */
export async function buildLeadOnboardingPayload(leadId: string, organizationId: string) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId },
    include: {
      source: true,
      assignedTo: { select: { name: true, email: true } },
      pipelineStage: { select: { name: true, isWonStage: true } },
      quotations: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { lines: { orderBy: { position: "asc" } } },
      },
      stageChanges: {
        orderBy: { createdAt: "asc" },
        select: { toStageName: true, createdAt: true },
      },
    },
  })
  if (!lead) return null

  const latestQuotation = lead.quotations[0] ?? null
  const quotationTotal = latestQuotation
    ? latestQuotation.lines.reduce((sum, line) => sum + Number(line.unitPrice) * line.quantity, 0) -
      Number(latestQuotation.discount ?? 0)
    : null

  return {
    leadId: lead.id,
    organizationId: lead.organizationId,
    convertedAt: (lead.convertedAt ?? new Date()).toISOString(),
    contact: {
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
    },
    source: {
      type: lead.source?.type ?? lead.sourceType,
      name: lead.source?.name ?? lead.sourceName,
    },
    value: lead.value !== null ? Number(lead.value) : null,
    currency: "INR",
    qualification: isLeadQualified(lead)
      ? {
          serviceInterest: lead.serviceInterest,
          budgetRange: lead.budgetRange,
          timeline: lead.timeline,
          decisionMaker: lead.decisionMaker,
          note: lead.qualificationNote,
        }
      : null,
    latestQuotation: latestQuotation
      ? {
          number: latestQuotation.number,
          status: latestQuotation.status,
          total: quotationTotal,
        }
      : null,
    assignedTo: lead.assignedTo ? { name: lead.assignedTo.name, email: lead.assignedTo.email } : null,
    stage: lead.pipelineStage?.name ?? null,
    stageHistory: lead.stageChanges.map((change) => ({
      stage: change.toStageName,
      at: change.createdAt.toISOString(),
    })),
  }
}

export type LeadOnboardingPayload = NonNullable<Awaited<ReturnType<typeof buildLeadOnboardingPayload>>>
