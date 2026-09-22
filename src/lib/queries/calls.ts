import "server-only"
import type { LeadStage } from "@prisma/client"
import { prisma } from "@/lib/db"

const OPEN_STAGES: LeadStage[] = ["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP"]

export type CallQueueFilters = {
  telecallerId?: string | null
  stage?: LeadStage | null
  dueFollowUpsOnly?: boolean
}

export async function getCallQueue(
  organizationId: string,
  filters: CallQueueFilters,
  { page = 1, pageSize = 25 }: { page?: number; pageSize?: number } = {}
) {
  const assignedToFilter =
    filters.telecallerId === "unassigned"
      ? { assignedToId: null }
      : filters.telecallerId
        ? { assignedToId: filters.telecallerId }
        : {}

  const where = {
    organizationId,
    ...assignedToFilter,
    ...(filters.stage ? { stage: filters.stage } : {}),
    ...(filters.dueFollowUpsOnly ? { nextFollowUpAt: { lte: new Date() } } : {}),
  }

  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      relationLoadStrategy: "join",
      where,
      include: { assignedTo: { select: { id: true, name: true } }, source: true },
      orderBy: [{ nextFollowUpAt: { sort: "asc", nulls: "last" } }, { receivedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.lead.count({ where }),
  ])

  return { leads, total }
}

export async function getLeadCallDetail(organizationId: string, leadId: string) {
  return prisma.lead.findFirst({
    relationLoadStrategy: "join",
    where: { id: leadId, organizationId },
    include: {
      source: true,
      assignedTo: { select: { id: true, name: true, email: true } },
      callLogs: {
        orderBy: { createdAt: "desc" },
        include: { calledBy: { select: { id: true, name: true } } },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        include: { sentBy: { select: { id: true, name: true } } },
      },
    },
  })
}

export async function getTelecallersForOrg(organizationId: string) {
  return prisma.membership.findMany({
    relationLoadStrategy: "join",
    where: { organizationId, role: "TELECALLER" },
    include: { user: { select: { id: true, name: true, email: true, active: true, createdAt: true } } },
    orderBy: { createdAt: "asc" },
  })
}

/**
 * Per-telecaller performance: assigned load by stage, calls made, and
 * conversion rate. Two grouped queries (not N+1 per telecaller) plus the
 * membership list, run concurrently.
 */
export async function getTelecallerPerformance(organizationId: string) {
  const [memberships, leadsByAssignee, callsByAssignee] = await Promise.all([
    prisma.membership.findMany({
      relationLoadStrategy: "join",
      where: { organizationId, role: "TELECALLER" },
      include: { user: { select: { id: true, name: true, email: true, active: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.lead.groupBy({
      by: ["assignedToId", "stage"],
      where: { organizationId, assignedToId: { not: null } },
      _count: { _all: true },
    }),
    prisma.callLog.groupBy({
      by: ["calledById"],
      where: { organizationId },
      _count: { _all: true },
    }),
  ])

  const callCountByUser = new Map(callsByAssignee.map((row) => [row.calledById, row._count._all]))

  return memberships.map((m) => {
    const rows = leadsByAssignee.filter((r) => r.assignedToId === m.userId)
    const totalAssigned = rows.reduce((sum, r) => sum + r._count._all, 0)
    const converted = rows.find((r) => r.stage === "CONVERTED")?._count._all ?? 0
    const open = rows
      .filter((r) => OPEN_STAGES.includes(r.stage))
      .reduce((sum, r) => sum + r._count._all, 0)

    return {
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      active: m.user.active,
      totalAssigned,
      openLeads: open,
      converted,
      callsMade: callCountByUser.get(m.userId) ?? 0,
      conversionRate: totalAssigned > 0 ? Math.round((converted / totalAssigned) * 1000) / 10 : 0,
    }
  })
}

export async function getFunnelCounts(organizationId: string) {
  const rows = await prisma.lead.groupBy({
    by: ["stage"],
    where: { organizationId },
    _count: { _all: true },
  })
  const byStage = new Map(rows.map((r) => [r.stage, r._count._all]))
  const stages: LeadStage[] = ["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP", "CONVERTED", "NOT_INTERESTED", "LOST"]
  return stages.map((stage) => ({ stage, count: byStage.get(stage) ?? 0 }))
}

export async function getUnassignedLeadCount(organizationId: string) {
  return prisma.lead.count({ where: { organizationId, assignedToId: null } })
}

const CLOSED_STAGES: LeadStage[] = ["CONVERTED", "NOT_INTERESTED", "LOST"]

/**
 * A telecaller's queue, grouped by what they should actually do next —
 * overdue/due follow-ups first, then untouched new leads, then everything
 * else still open, with closed leads set aside. One query, grouped in
 * memory, so opening "My Calls" costs a single round trip.
 */
export async function getTelecallerDashboard(organizationId: string, telecallerId: string) {
  const leads = await prisma.lead.findMany({
    relationLoadStrategy: "join",
    where: { organizationId, assignedToId: telecallerId },
    include: { source: true },
    orderBy: [{ nextFollowUpAt: { sort: "asc", nulls: "last" } }, { receivedAt: "desc" }],
    take: 300,
  })

  const now = new Date()
  type QueueLead = (typeof leads)[number]
  const overdue: QueueLead[] = []
  const upcoming: QueueLead[] = []
  const newLeads: QueueLead[] = []
  const inProgress: QueueLead[] = []
  const closed: QueueLead[] = []

  for (const lead of leads) {
    if (CLOSED_STAGES.includes(lead.stage)) {
      closed.push(lead)
    } else if (lead.nextFollowUpAt) {
      if (lead.nextFollowUpAt <= now) overdue.push(lead)
      else upcoming.push(lead)
    } else if (lead.stage === "NEW") {
      newLeads.push(lead)
    } else {
      inProgress.push(lead)
    }
  }

  return { overdue, upcoming, newLeads, inProgress, closed }
}
