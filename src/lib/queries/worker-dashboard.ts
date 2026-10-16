import "server-only";
import { prisma } from "@/lib/db";
import { addDays, formatDateInZone, zonedDayStartUtc } from "@/lib/timezone";
import { classifyLeadHealth, type LeadHealth } from "@/lib/lead-health";

export type WorkerDashboardPeriod = "today" | "7d" | "month";

export async function getWorkerDashboard(
  organizationId: string,
  userId: string,
  timeZone: string,
  period: WorkerDashboardPeriod = "month",
  /** Which stages count as "mine": telecallers own the stages given to telecallers, members the stages of their teams. */
  worker?: { role: "TELECALLER" | "MEMBER"; membershipId: string },
) {
  const today = formatDateInZone(new Date(), timeZone);
  const tomorrow = zonedDayStartUtc(addDays(today, 1), timeZone);
  const periodStartDate = period === "today"
    ? today
    : period === "7d"
      ? addDays(today, -6)
      : `${today.slice(0, 8)}01`;
  const periodStart = zonedDayStartUtc(periodStartDate, timeZone);
  const now = new Date();
  const trendStart = zonedDayStartUtc(addDays(today, -13), timeZone);
  const [leads, callsInPeriod, movesInPeriod, recentMoves, pipelines, ownedStages, trendCalls] = await Promise.all([
    prisma.lead.findMany({
      relationLoadStrategy: "join",
      where: { organizationId, assignedToId: userId },
      include: {
        pipeline: { select: { name: true } },
        pipelineStage: {
          select: {
            id: true,
            name: true,
            color: true,
            isEntryStage: true,
            isWonStage: true,
            isLostStage: true,
          },
        },
        callLogs: {
          select: { createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        messages: {
          select: { createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        notes: {
          select: { createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        stageChanges: {
          select: { createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: [
        { nextFollowUpAt: { sort: "asc", nulls: "last" } },
        { receivedAt: "desc" },
      ],
    }),
    prisma.callLog.findMany({
      where: {
        organizationId,
        calledById: userId,
        createdAt: { gte: periodStart, lt: tomorrow },
      },
      select: { outcome: true },
    }),
    prisma.leadStageChange.findMany({
      where: {
        organizationId,
        changedById: userId,
        createdAt: { gte: periodStart, lt: tomorrow },
      },
      select: {
        toStageName: true,
        lead: { select: { id: true, pipelineId: true, value: true } },
      },
    }),
    prisma.leadStageChange.findMany({
      where: { organizationId, changedById: userId },
      include: { lead: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.pipeline.findMany({
      where: { organizationId },
      select: {
        id: true,
        stages: { where: { isWonStage: true }, select: { name: true } },
      },
    }),
    // Reports only cover the stages this person works. What belongs to someone else stays out of sight.
    prisma.pipelineStage.findMany({
      where: {
        pipeline: { organizationId },
        ...(worker?.role === "MEMBER"
          ? { handlerType: "TEAM" as const, handlerTeam: { memberships: { some: { membershipId: worker.membershipId } } } }
          : { handlerType: "TELECALLER" as const }),
      },
      select: { id: true, name: true, isWonStage: true },
    }),
    prisma.callLog.findMany({
      where: { organizationId, calledById: userId, createdAt: { gte: trendStart, lt: tomorrow } },
      select: { outcome: true, createdAt: true },
      take: 5000,
    }),
  ]);

  const open = leads.filter((lead) =>
    lead.pipelineStage
      ? !(lead.pipelineStage.isWonStage || lead.pipelineStage.isLostStage)
      : !["CONVERTED", "NOT_INTERESTED", "LOST"].includes(lead.stage),
  );
  const overdue = open.filter(
    (lead) => lead.nextFollowUpAt && lead.nextFollowUpAt < now,
  );
  const dueToday = open.filter(
    (lead) =>
      lead.nextFollowUpAt &&
      lead.nextFollowUpAt >= now &&
      lead.nextFollowUpAt < tomorrow,
  );
  const untouched = open.filter(
    (lead) => lead.pipelineStage?.isEntryStage && lead.callLogs.length === 0,
  );
  const healthCounts: Record<LeadHealth, number> = { HOT: 0, WARM: 0, COLD: 0, STALE: 0 };
  for (const lead of open) {
    const health = classifyLeadHealth({
      receivedAt: lead.receivedAt,
      lastContactedAt: lead.lastContactedAt,
      nextFollowUpAt: lead.nextFollowUpAt,
      stageEnteredAt: lead.stageChanges[0]?.createdAt ?? lead.receivedAt,
    }, now).health;
    healthCounts[health] += 1;
  }

  const ownedStageIds = new Set(ownedStages.map((stage) => stage.id));
  const showConverted = ownedStages.some((stage) => stage.isWonStage);
  const wonStageNames = new Set(
    pipelines.flatMap((pipeline) =>
      pipeline.stages.map((stage) => `${pipeline.id}:${stage.name}`),
    ),
  );
  const wonLeadIds = new Set(
    movesInPeriod
      .filter((move) => move.lead.pipelineId && wonStageNames.has(`${move.lead.pipelineId}:${move.toStageName}`))
      .map((move) => move.lead.id),
  );
  const priority = open
    .map((lead) => {
      const activity = [
        lead.receivedAt,
        lead.callLogs[0]?.createdAt,
        lead.messages[0]?.createdAt,
        lead.notes[0]?.createdAt,
      ].filter(Boolean) as Date[];
      const lastActivityAt = new Date(
        Math.max(...activity.map((date) => date.getTime())),
      );
      const reason =
        lead.nextFollowUpAt && lead.nextFollowUpAt < now
          ? "Follow-up overdue"
          : lead.pipelineStage?.isEntryStage && !lead.callLogs.length
            ? "New lead awaiting first call"
            : now.getTime() - lastActivityAt.getTime() > 3 * 86_400_000
              ? "No activity for 3+ days"
              : null;
      return {
        id: lead.id,
        name: lead.name ?? "Unnamed lead",
        pipelineName: lead.pipeline?.name ?? "Pipeline",
        stageName: lead.pipelineStage?.name ?? lead.stage,
        nextFollowUpAt: lead.nextFollowUpAt?.toISOString() ?? null,
        lastActivityAt: lastActivityAt.toISOString(),
        reason,
      };
    })
    .filter((lead) => lead.reason)
    .sort((a, b) =>
      (a.nextFollowUpAt ?? a.lastActivityAt).localeCompare(
        b.nextFollowUpAt ?? b.lastActivityAt,
      ),
    )
    .slice(0, 8);

  const stageMap = new Map<
    string,
    { name: string; color: string; count: number }
  >();
  for (const lead of open) {
    // A lead sitting in a stage this person does not work is not part of their stage report.
    if (lead.pipelineStage && !ownedStageIds.has(lead.pipelineStage.id)) continue;
    const name = lead.pipelineStage?.name ?? lead.stage;
    const row = stageMap.get(name) ?? {
      name,
      color: lead.pipelineStage?.color ?? "#737373",
      count: 0,
    };
    row.count += 1;
    stageMap.set(name, row);
  }

  const byDay = new Map<string, { calls: number; connected: number }>();
  for (const call of trendCalls) {
    const day = formatDateInZone(call.createdAt, timeZone);
    const row = byDay.get(day) ?? { calls: 0, connected: 0 };
    row.calls += 1;
    if (call.outcome === "CONNECTED") row.connected += 1;
    byDay.set(day, row);
  }
  const trend = Array.from({ length: 14 }, (_, index) => {
    const day = addDays(today, index - 13);
    const row = byDay.get(day);
    return { day, calls: row?.calls ?? 0, connected: row?.connected ?? 0 };
  });
  const weekCalls = trend.slice(7).reduce((sum, row) => sum + row.calls, 0);
  const previousWeekCalls = trend.slice(0, 7).reduce((sum, row) => sum + row.calls, 0);
  // Consecutive days with at least one call, counting back from today (or from yesterday if today has none yet).
  let streak = 0;
  for (let index = 13; index >= 0; index -= 1) {
    if (trend[index].calls > 0) streak += 1;
    else if (index === 13) continue;
    else break;
  }

  return {
    showConverted,
    trend,
    week: { calls: weekCalls, previousCalls: previousWeekCalls },
    streak,
    callsToday: trend[13].calls,
    summary: {
      open: open.length,
      overdue: overdue.length,
      dueToday: dueToday.length,
      untouched: untouched.length,
      callsInPeriod: callsInPeriod.length,
      connectedInPeriod: callsInPeriod.filter((call) => call.outcome === "CONNECTED")
        .length,
      movesInPeriod: movesInPeriod.length,
      wonInPeriod: showConverted ? wonLeadIds.size : 0,
    },
    period: {
      value: period,
      label: period === "today" ? "Today" : period === "7d" ? "Last 7 days" : "This month",
      from: periodStart.toISOString(),
      to: tomorrow.toISOString(),
    },
    health: healthCounts,
    stages: [...stageMap.values()].sort((a, b) => b.count - a.count),
    priority,
    recentMoves: recentMoves.map((move) => ({
      id: move.id,
      leadId: move.lead.id,
      leadName: move.lead.name ?? "Unnamed lead",
      toStageName: move.toStageName,
      toAssigneeName: move.toAssigneeName,
      createdAt: move.createdAt.toISOString(),
    })),
  };
}
