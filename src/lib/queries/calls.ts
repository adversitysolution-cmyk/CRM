import "server-only"
import { interestRank } from "@/lib/journeys/interest-rules"
import type { LeadStage, CallOutcome } from "@prisma/client"
import { prisma } from "@/lib/db"
import { CALL_OUTCOMES } from "@/lib/lead-stage"
import { classifyLeadHealth, HEALTH_PRIORITY } from "@/lib/lead-health"
import { computeLeadScore } from "@/lib/lead-score"
import { isLeadQualified } from "@/lib/qualification"

const OPEN_STAGES: LeadStage[] = ["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP"]
const ALL_STAGES: LeadStage[] = ["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP", "CONVERTED", "NOT_INTERESTED", "LOST"]
const DAY_MS = 24 * 60 * 60 * 1000

export type CallQueueFilters = {
  telecallerId?: string | null
  stage?: LeadStage | null
  dueFollowUpsOnly?: boolean
}

export async function getCallQueue(
  organizationId: string,
  filters: CallQueueFilters,
  { page = 1, pageSize = 25 }: { page?: number; pageSize?: number } = {},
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
    ...(filters.dueFollowUpsOnly
      ? { nextFollowUpAt: { lte: new Date() } }
      : {}),
  }

  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      relationLoadStrategy: "join",
      where,
      include: {
        assignedTo: { select: { id: true, name: true } },
        source: true,
      },
      orderBy: [
        // Very interested leads first, then Interested, then the usual order by next follow-up.
        { interestLevel: { sort: "asc", nulls: "last" } },
        { nextFollowUpAt: { sort: "asc", nulls: "last" } },
        { receivedAt: "desc" },
      ],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.lead.count({ where }),
  ])

  return { leads, total }
}

export async function getLeadCallDetail(
  organizationId: string,
  leadId: string,
) {
  return prisma.lead.findFirst({
    relationLoadStrategy: "join",
    where: { id: leadId, organizationId },
    include: {
      source: true,
      assignedTo: { select: { id: true, name: true, email: true } },
      possibleDuplicateOf: { select: { id: true, name: true, receivedAt: true } },
      pipelineStage: {
        select: {
          id: true, name: true, color: true, isWonStage: true, isLostStage: true,
          allowWhatsApp: true, allowEmail: true, allowMeeting: true, allowQuotation: true, allowPayment: true, allowWebhook: true,
        },
      },
      pipeline: {
        include: {
          stages: {
            orderBy: { position: "asc" },
            select: { id: true, name: true, color: true, position: true, handlerType: true, handlerTeamId: true, isWonStage: true, isLostStage: true },
          },
        },
      },
      callLogs: {
        orderBy: { createdAt: "desc" },
        include: { calledBy: { select: { id: true, name: true } } },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        include: { sentBy: { select: { id: true, name: true } } },
      },
      notes: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { id: true, name: true } } },
      },
      stageChanges: {
        orderBy: { createdAt: "desc" },
        include: { changedBy: { select: { id: true, name: true } } },
      },
      journeyEnrollments: {
        where: { status: { in: ["ACTIVE", "WAITING", "ON_HOLD"] } },
        orderBy: { enrolledAt: "desc" },
        take: 10,
        select: { id: true, status: true, heldAt: true, heldReason: true, enrolledAt: true, nextRunAt: true, currentNodeId: true, journeyId: true, journey: { select: { name: true, isPlan: true, planPurpose: true } }, version: { select: { graph: true } } },
      },
      trackedLinks: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, kind: true, createdAt: true, clickCount: true, lastClickedAt: true, product: { select: { name: true } }, file: { select: { title: true } } },
      },
      events: {
        orderBy: { createdAt: "desc" },
        take: 60,
        select: { id: true, createdAt: true, type: true, summary: true, actor: { select: { name: true } } },
      },
      whatsappMessages: {
        where: { OR: [{ direction: "INBOUND" }, { sentById: null }] },
        orderBy: { createdAt: "desc" },
        take: 40,
        select: { id: true, createdAt: true, direction: true, kind: true, body: true, templateName: true },
      },
      quotations: {
        orderBy: { createdAt: "desc" },
        include: {
          lines: { orderBy: { position: "asc" } },
          statusChanges: { orderBy: { createdAt: "asc" }, include: { changedBy: { select: { name: true } } } },
        },
      },
      meetings: {
        orderBy: { scheduledAt: "desc" },
        include: {
          createdBy: { select: { id: true, name: true } },
          booking: {
            select: { id: true, hostId: true, status: true, locationType: true },
          },
        },
      },
      payments: {
        orderBy: { receivedAt: "desc" },
        include: { recordedBy: { select: { id: true, name: true } } },
      },
    },
  })
}

export async function getTelecallerById(organizationId: string, telecallerId: string) {
  return prisma.membership.findFirst({
    where: { organizationId, userId: telecallerId, role: "TELECALLER" },
    include: { user: { select: { id: true, name: true, email: true, active: true, createdAt: true } } },
  })
}

/**
 * Everyone a lead can actually be handed to — Telecallers and Members, not
 * Owner/Admin (they manage the workspace, they don't sit in a personal
 * queue). Used for the Leads page's assign-to dropdowns and the pipeline
 * stage's "default owner" picker; includes `title` (the free-text function
 * label, e.g. "Business Developer") so those pickers can show it. Active
 * members only — a deactivated person shouldn't be pickable for new work.
 */
export async function getAssignableMembersForOrg(organizationId: string, roles: ("TELECALLER" | "MEMBER")[] = ["TELECALLER"]) {
  return prisma.membership.findMany({
    relationLoadStrategy: "join",
    where: { organizationId, role: { in: roles }, user: { active: true } },
    include: {
      user: { select: { id: true, name: true, email: true, active: true } },
    },
    orderBy: { createdAt: "asc" },
  })
}

/** Same Telecaller+Member set as getAssignableMembersForOrg, but including inactive ones — for the team management page, which needs to show/reactivate them. */
export async function getTeamForOrg(organizationId: string) {
  return prisma.membership.findMany({
    relationLoadStrategy: "join",
    where: { organizationId, role: { in: ["TELECALLER", "MEMBER"] } },
    include: {
      user: { select: { id: true, name: true, email: true, active: true, createdAt: true } },
      teamMemberships: { include: { team: { select: { id: true, name: true, active: true } } } },
    },
    orderBy: { createdAt: "asc" },
  })
}

/** Workspace owner and administrators, kept separate from operational workers. */
export async function getWorkspaceManagersForOrg(organizationId: string) {
  return prisma.membership.findMany({
    relationLoadStrategy: "join",
    where: { organizationId, role: { in: ["OWNER", "ADMIN"] } },
    include: {
      user: { select: { id: true, name: true, email: true, active: true, createdAt: true } },
    },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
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
      include: {
        user: { select: { id: true, name: true, email: true, active: true } },
      },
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

  const callCountByUser = new Map(
    callsByAssignee.map((row) => [row.calledById, row._count._all]),
  )

  return memberships.map((m) => {
    const rows = leadsByAssignee.filter((r) => r.assignedToId === m.userId)
    const totalAssigned = rows.reduce((sum, r) => sum + r._count._all, 0)
    const converted =
      rows.find((r) => r.stage === "CONVERTED")?._count._all ?? 0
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
      conversionRate:
        totalAssigned > 0
          ? Math.round((converted / totalAssigned) * 1000) / 10
          : 0,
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
  const stages: LeadStage[] = [
    "NEW",
    "ATTEMPTED",
    "CONTACTED",
    "FOLLOW_UP",
    "CONVERTED",
    "NOT_INTERESTED",
    "LOST",
  ]
  return stages.map((stage) => ({ stage, count: byStage.get(stage) ?? 0 }))
}

const CLOSED_STAGES: LeadStage[] = ["CONVERTED", "NOT_INTERESTED", "LOST"]

/**
 * A telecaller's queue, grouped by what they should actually do next —
 * overdue/due follow-ups first, then untouched new leads, then everything
 * else still open, with closed leads set aside. One query, grouped in
 * memory, so opening "My Calls" costs a single round trip.
 *
 * "New" and "closed" are read off the lead's own PipelineStage
 * (isEntryStage/isWonStage/isLostStage) when it has one, so a custom
 * pipeline's stages classify correctly — falling back to the legacy `stage`
 * enum only for a lead that predates pipelines (stageId null).
 */
export async function getTelecallerDashboard(
  organizationId: string,
  telecallerId: string,
) {
  const leads = await prisma.lead.findMany({
    relationLoadStrategy: "join",
    where: { organizationId, assignedToId: telecallerId },
    include: { source: true, pipeline: { select: { id: true, name: true } }, pipelineStage: true },
    orderBy: [
      { nextFollowUpAt: { sort: "asc", nulls: "last" } },
      { receivedAt: "desc" },
    ],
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
    const isClosed = lead.pipelineStage
      ? lead.pipelineStage.isWonStage || lead.pipelineStage.isLostStage
      : CLOSED_STAGES.includes(lead.stage)
    const isNew = lead.pipelineStage ? lead.pipelineStage.isEntryStage : lead.stage === "NEW"

    if (isClosed) {
      closed.push(lead)
    } else if (lead.nextFollowUpAt) {
      if (lead.nextFollowUpAt <= now) overdue.push(lead)
      else upcoming.push(lead)
    } else if (isNew) {
      newLeads.push(lead)
    } else {
      inProgress.push(lead)
    }
  }

  return { overdue, upcoming, newLeads, inProgress, closed, all: leads }
}

/**
 * Personal queue tabs come from the configured stages this worker can own.
 * Telecallers see TELECALLER stages; Members see stages assigned to one of
 * their business teams. The lead query remains assignment-scoped, so only
 * the selected owner sees and operates a handed-off lead.
 */
export async function getWorkerStageQueue(
  organizationId: string,
  userId: string,
  membershipId: string,
  role: "TELECALLER" | "MEMBER",
) {
  const [rawLeads, stages] = await Promise.all([
    prisma.lead.findMany({
      relationLoadStrategy: "join",
      where: {
        organizationId,
        assignedToId: userId,
        dormantAt: null,
        OR: [
          {
            pipelineStage: {
              is: { isWonStage: false, isLostStage: false },
            },
          },
          {
            stageId: null,
            stage: { notIn: CLOSED_STAGES },
          },
        ],
      },
      include: {
        source: true,
        pipeline: { select: { id: true, name: true } },
        pipelineStage: true,
        stageChanges: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      },
      // Fetched unpaginated (capped at 300, a telecaller's queue is never
      // anywhere near that) and re-sorted by health in JS below — health
      // depends on "now" so it can't be a plain DB column/ORDER BY without
      // a cron keeping it fresh, and this queue is small enough that
      // computing it on every read is cheap and always accurate.
      orderBy: [
        { nextFollowUpAt: { sort: "asc", nulls: "last" } },
        { receivedAt: "desc" },
      ],
      take: 300,
    }),
    prisma.pipelineStage.findMany({
      where: {
        pipeline: { organizationId },
        ...(role === "TELECALLER"
          ? { handlerType: "TELECALLER" as const }
          : {
              handlerType: "TEAM" as const,
              handlerTeam: { memberships: { some: { membershipId } } },
            }),
      },
      select: { id: true, name: true, color: true, position: true, pipeline: { select: { id: true, name: true } } },
      orderBy: [{ pipeline: { createdAt: "asc" } }, { position: "asc" }],
    }),
  ])

  const now = new Date()
  const leads = rawLeads
    .map((lead) => {
      const { health, reason } = classifyLeadHealth(
        {
          receivedAt: lead.receivedAt,
          lastContactedAt: lead.lastContactedAt,
          nextFollowUpAt: lead.nextFollowUpAt,
          stageEnteredAt: lead.stageChanges[0]?.createdAt ?? lead.receivedAt,
        },
        now
      )
      const score = computeLeadScore({
        value: lead.value !== null ? Number(lead.value) : null,
        sourceType: lead.sourceType,
        isQualified: isLeadQualified(lead),
        health,
      })
      return { ...lead, health, healthReason: reason, score }
    })
    // Very interested first, then Interested (a journey flagged them), then by health as before.
    .sort((a, b) => interestRank(b.interestLevel) - interestRank(a.interestLevel) || HEALTH_PRIORITY[a.health] - HEALTH_PRIORITY[b.health])

  return { leads, stages }
}

/** What needs a worker's attention now: follow-ups that are due, plus customers who wrote and are waiting for a reply. Cheap single count query. */
export async function getDueFollowUpCount(
  organizationId: string,
  telecallerId: string,
) {
  return prisma.lead.count({
    where: {
      organizationId,
      assignedToId: telecallerId,
      dormantAt: null,
      OR: [{ nextFollowUpAt: { lte: new Date() } }, { awaitingReplySince: { not: null } }],
    },
  })
}

/** Org-wide call outcome breakdown + connection rate, for the reports page. */
export async function getOutcomeBreakdown(organizationId: string, telecallerId?: string) {
  const rows = await prisma.callLog.groupBy({
    by: ["outcome"],
    where: { organizationId, ...(telecallerId ? { calledById: telecallerId } : {}) },
    _count: { _all: true },
  })
  const byOutcome = new Map(rows.map((r) => [r.outcome, r._count._all]))
  const total = rows.reduce((sum, r) => sum + r._count._all, 0)
  const connected = byOutcome.get("CONNECTED") ?? 0

  return {
    total,
    connectionRate: total > 0 ? Math.round((connected / total) * 1000) / 10 : 0,
    breakdown: CALL_OUTCOMES.map((outcome) => ({
      outcome,
      count: byOutcome.get(outcome as CallOutcome) ?? 0,
    })),
  }
}

/**
 * Everything for one telecaller's drill-down report page: calls/day (30d),
 * outcome breakdown, connection rate, pipeline stage distribution, recent
 * call notes, overdue-follow-up count, and average time from lead received
 * to first call. Response time is computed in one raw query (a per-lead
 * correlated subquery would be N round trips otherwise); everything else is
 * two more queries run concurrently — three round trips total regardless of
 * how many calls/leads this telecaller has.
 */
export async function getTelecallerDrillDown(organizationId: string, telecallerId: string) {
  const since = new Date(Date.now() - 30 * DAY_MS)

  const [calls, stageRows, avgResponseRows, overdueCount, totalAssigned] = await Promise.all([
    prisma.callLog.findMany({
      where: { organizationId, calledById: telecallerId },
      orderBy: { createdAt: "desc" },
      take: 500,
      include: { lead: { select: { id: true, name: true } } },
    }),
    prisma.lead.groupBy({
      by: ["stage"],
      where: { organizationId, assignedToId: telecallerId },
      _count: { _all: true },
    }),
    prisma.$queryRaw<{ avg_seconds: number | null }[]>`
      SELECT AVG(EXTRACT(EPOCH FROM (fc.first_call - l."receivedAt")))::float AS avg_seconds
      FROM "Lead" l
      JOIN LATERAL (
        SELECT MIN(c."createdAt") AS first_call FROM "CallLog" c WHERE c."leadId" = l.id
      ) fc ON true
      WHERE l."assignedToId" = ${telecallerId} AND l."organizationId" = ${organizationId} AND fc.first_call IS NOT NULL
    `,
    prisma.lead.count({
      where: { organizationId, assignedToId: telecallerId, nextFollowUpAt: { lte: new Date() } },
    }),
    prisma.lead.count({ where: { organizationId, assignedToId: telecallerId } }),
  ])

  const callsPerDay = new Map<string, number>()
  for (let i = 0; i < 30; i++) {
    const d = new Date(since.getTime() + i * DAY_MS)
    callsPerDay.set(d.toISOString().slice(0, 10), 0)
  }
  const outcomeCounts = new Map<string, number>()
  const recentNotes: { leadId: string; leadName: string | null; outcome: string; note: string; createdAt: Date }[] = []

  for (const c of calls) {
    if (c.createdAt >= since) {
      const key = c.createdAt.toISOString().slice(0, 10)
      if (callsPerDay.has(key)) callsPerDay.set(key, (callsPerDay.get(key) ?? 0) + 1)
    }
    outcomeCounts.set(c.outcome, (outcomeCounts.get(c.outcome) ?? 0) + 1)
    if (c.notes && recentNotes.length < 30) {
      recentNotes.push({ leadId: c.lead.id, leadName: c.lead.name, outcome: c.outcome, note: c.notes, createdAt: c.createdAt })
    }
  }

  const totalCalls = calls.length
  const connected = outcomeCounts.get("CONNECTED") ?? 0
  const stageByName = new Map(stageRows.map((r) => [r.stage, r._count._all]))

  return {
    callsPerDay: [...callsPerDay.entries()].map(([date, count]) => ({ date, count })),
    outcomeBreakdown: CALL_OUTCOMES.map((outcome) => ({ outcome, count: outcomeCounts.get(outcome) ?? 0 })),
    connectionRate: totalCalls > 0 ? Math.round((connected / totalCalls) * 1000) / 10 : 0,
    totalCalls,
    stageProgression: ALL_STAGES.map((stage) => ({ stage, count: stageByName.get(stage) ?? 0 })),
    totalAssigned,
    overdueCount,
    avgResponseSeconds: avgResponseRows[0]?.avg_seconds ?? null,
    recentNotes,
  }
}
