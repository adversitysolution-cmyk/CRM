import "server-only"
import { prisma } from "@/lib/db"

/**
 * Won leads, separate from the working pipeline — "this is the profit you
 * made", not just another kanban column. dueForReconnect leads first (the
 * ones about to re-enter the pipeline), then most recently converted.
 */
export async function getWonLeads(organizationId: string) {
  const now = new Date()
  const leads = await prisma.lead.findMany({
    where: { organizationId, pipelineStage: { isWonStage: true } },
    include: {
      assignedTo: { select: { id: true, name: true } },
      pipelineStage: { select: { name: true, color: true } },
      quotations: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { number: true, status: true, lines: { select: { unitPrice: true, quantity: true } }, discount: true },
      },
    },
    orderBy: [{ reconnectAt: { sort: "asc", nulls: "last" } }, { convertedAt: "desc" }],
  })

  return leads.map((lead) => {
    const latestQuotation = lead.quotations[0] ?? null
    const quotationTotal = latestQuotation
      ? latestQuotation.lines.reduce((sum, line) => sum + Number(line.unitPrice) * line.quantity, 0) -
        Number(latestQuotation.discount ?? 0)
      : null
    return {
      id: lead.id,
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      value: lead.value !== null ? Number(lead.value) : null,
      convertedAt: lead.convertedAt,
      reconnectAt: lead.reconnectAt,
      dueForReconnect: lead.reconnectAt !== null && lead.reconnectAt <= now,
      stageName: lead.pipelineStage?.name ?? null,
      assignedTo: lead.assignedTo ? { id: lead.assignedTo.id, name: lead.assignedTo.name } : null,
      latestQuotation: latestQuotation ? { number: latestQuotation.number, total: quotationTotal } : null,
    }
  })
}
