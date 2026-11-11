import "server-only";
import { prisma } from "@/lib/db";
import { formatDateInZone, resolveDateRange } from "@/lib/timezone";
import { summariseResponses } from "@/lib/response-stats";
import { BARRIERS } from "@/lib/stock-alert-whatsapp";

export type OperationsFilters = {
  from?: string | null;
  to?: string | null;
  pipeline?: string | null;
  team?: string | null;
  member?: string | null;
};
export type OperationsReport = Awaited<ReturnType<typeof getOperationsReport>>;

export async function getOperationsReport(
  organizationId: string,
  timeZone: string,
  filters: OperationsFilters,
) {
  const range = resolveDateRange(filters.from, filters.to, timeZone);
  const members = await prisma.membership.findMany({
    relationLoadStrategy: "join",
    where: {
      organizationId,
      role: { in: ["TELECALLER", "MEMBER"] },
      ...(filters.team
        ? { teamMemberships: { some: { teamId: filters.team } } }
        : {}),
    },
    include: {
      user: { select: { id: true, name: true, active: true } },
      teamMemberships: {
        include: { team: { select: { id: true, name: true } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  const allowedIds = members.map((member) => member.userId);
  const memberIds = filters.member
    ? allowedIds.filter((id) => id === filters.member)
    : allowedIds;
  const activityMemberFilter =
    filters.member || filters.team ? { in: memberIds } : undefined;
  const leadWhere = {
    organizationId,
    ...(filters.pipeline ? { pipelineId: filters.pipeline } : {}),
    ...(filters.team || filters.member
      ? { assignedToId: { in: memberIds } }
      : {}),
  };
  const [leads, calls, moves, pipelines, teams, org, replyEvents] = await Promise.all([
    prisma.lead.findMany({
      relationLoadStrategy: "join",
      where: leadWhere,
      include: {
        assignedTo: { select: { id: true, name: true } },
        pipeline: { select: { id: true, name: true } },
        pipelineStage: {
          select: {
            name: true,
            isEntryStage: true,
            isWonStage: true,
            isLostStage: true,
          },
        },
        callLogs: {
          select: { createdAt: true },
          orderBy: { createdAt: "asc" },
          take: 1,
        },
      },
    }),
    prisma.callLog.findMany({
      where: {
        organizationId,
        createdAt: range,
          ...(activityMemberFilter
            ? { calledById: activityMemberFilter }
            : {}),
        ...(filters.pipeline ? { lead: { pipelineId: filters.pipeline } } : {}),
      },
      select: { calledById: true, outcome: true, createdAt: true },
    }),
    prisma.leadStageChange.findMany({
      where: {
        organizationId,
        createdAt: range,
          ...(activityMemberFilter
            ? { changedById: activityMemberFilter }
            : {}),
        ...(filters.pipeline ? { lead: { pipelineId: filters.pipeline } } : {}),
      },
      select: { changedById: true, toStageName: true, createdAt: true },
    }),
    prisma.pipeline.findMany({
      where: { organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.team.findMany({
      where: { organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.organization.findUnique({ where: { id: organizationId }, select: { firstResponseMinutes: true } }),
    // How quickly customers who wrote were answered, and how often someone was late (recorded on lead timelines by the reply clock).
    prisma.leadEvent.findMany({
      where: {
        organizationId,
        type: { in: ["REPLIED", "REPLY_OVERDUE"] },
        createdAt: range,
        ownerId: activityMemberFilter ?? { not: null },
        ...(filters.pipeline ? { lead: { pipelineId: filters.pipeline } } : {}),
      },
      select: { ownerId: true, type: true, minutes: true },
    }),
  ]);
  const target = org?.firstResponseMinutes ?? 15;
  const asReplies = (rows: typeof replyEvents) => rows.map((row) => ({ type: row.type as "REPLIED" | "REPLY_OVERDUE", minutes: row.minutes }));
  const now = new Date();
  // Inactive leads are set aside and do not count as open work.
  const inactiveCount = leads.filter((lead) => lead.dormantAt).length;
  const open = leads.filter((lead) => !lead.dormantAt).filter((lead) =>
    lead.pipelineStage
      ? !(lead.pipelineStage.isWonStage || lead.pipelineStage.isLostStage)
      : !["CONVERTED", "NOT_INTERESTED", "LOST"].includes(lead.stage),
  );
  const unassigned = open.filter((lead) => !lead.assignedToId);
  const overdue = open.filter(
    (lead) => lead.nextFollowUpAt && lead.nextFollowUpAt < now,
  );
  const stale = open.filter(
    (lead) =>
      now.getTime() -
        Math.max(
          lead.receivedAt.getTime(),
          lead.lastContactedAt?.getTime() ?? 0,
        ) >
      3 * 86_400_000,
  );
  const newInPeriod = leads.filter(
    (lead) =>
      (!range.gte || lead.receivedAt >= range.gte) &&
      (!range.lt || lead.receivedAt < range.lt),
  );
  const workload = members
    .filter((member) => !filters.member || member.userId === filters.member)
    .map((member) => {
      const assigned = open.filter(
        (lead) => lead.assignedToId === member.userId,
      );
      const memberCalls = calls.filter(
        (call) => call.calledById === member.userId,
      );
      const memberMoves = moves.filter(
        (move) => move.changedById === member.userId,
      );
      return {
        id: member.userId,
        name: member.user.name,
        active: member.user.active,
        role: member.role,
        title: member.title,
        teams: member.teamMemberships.map((item) => item.team.name),
        open: assigned.length,
        overdue: assigned.filter(
          (lead) => lead.nextFollowUpAt && lead.nextFollowUpAt < now,
        ).length,
        untouched: assigned.filter(
          (lead) =>
            lead.pipelineStage?.isEntryStage && lead.callLogs.length === 0,
        ).length,
        calls: memberCalls.length,
        connected: memberCalls.filter((call) => call.outcome === "CONNECTED")
          .length,
        stageMoves: memberMoves.length,
        responses: summariseResponses(asReplies(replyEvents.filter((event) => event.ownerId === member.userId)), target),
      };
    });
  const dailyMap = new Map<
    string,
    { date: string; calls: number; moves: number }
  >();
  for (const call of calls) {
    const date = formatDateInZone(call.createdAt, timeZone);
    const row = dailyMap.get(date) ?? { date, calls: 0, moves: 0 };
    row.calls++;
    dailyMap.set(date, row);
  }
  for (const move of moves) {
    const date = formatDateInZone(move.createdAt, timeZone);
    const row = dailyMap.get(date) ?? { date, calls: 0, moves: 0 };
    row.moves++;
    dailyMap.set(date, row);
  }
  const attention = [
    ...overdue.map((lead) => ({
      id: lead.id,
      name: lead.name ?? "Unnamed lead",
      owner: lead.assignedTo?.name ?? "Unassigned",
      pipeline: lead.pipeline?.name ?? "Legacy",
      stage: lead.pipelineStage?.name ?? lead.stage,
      reason: "Follow-up overdue",
    })),
    ...unassigned.map((lead) => ({
      id: lead.id,
      name: lead.name ?? "Unnamed lead",
      owner: "Unassigned",
      pipeline: lead.pipeline?.name ?? "Legacy",
      stage: lead.pipelineStage?.name ?? lead.stage,
      reason: "Needs an owner",
    })),
    ...stale
      .filter((lead) => !overdue.some((item) => item.id === lead.id))
      .map((lead) => ({
        id: lead.id,
        name: lead.name ?? "Unnamed lead",
        owner: lead.assignedTo?.name ?? "Unassigned",
        pipeline: lead.pipeline?.name ?? "Legacy",
        stage: lead.pipelineStage?.name ?? lead.stage,
        reason: "No contact for 3+ days",
      })),
  ].slice(0, 50);
  // What open leads say is holding them back, and how many people have been spoken to but not asked yet.
  const barriers = BARRIERS.map((barrier) => ({ key: barrier.key, label: barrier.label, count: open.filter((lead) => lead.barrier === barrier.key).length }));
  const barrierNotAsked = open.filter((lead) => !lead.barrier && lead.lastContactedAt).length;
  return {
    barriers,
    barrierNotAsked,
    options: {
      pipelines,
      teams,
      members: members.map((member) => ({
        id: member.userId,
        name: member.user.name,
      })),
    },
    summary: {
      open: open.length,
      newLeads: newInPeriod.length,
      inactive: inactiveCount,
      unassigned: unassigned.length,
      overdue: overdue.length,
      stale: stale.length,
      calls: calls.length,
      connected: calls.filter((call) => call.outcome === "CONNECTED").length,
      stageMoves: moves.length,
      responses: summariseResponses(asReplies(replyEvents.filter((event) => !!event.ownerId && memberIds.includes(event.ownerId))), target),
      targetMinutes: target,
    },
    workload,
    daily: [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    attention,
  };
}
