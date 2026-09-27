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
  const [leads, callsInPeriod, movesInPeriod, recentMoves, pipelines] = await Promise.all([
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
    const name = lead.pipelineStage?.name ?? lead.stage;
    const row = stageMap.get(name) ?? {
      name,
      color: lead.pipelineStage?.color ?? "#737373",
      count: 0,
    };
    row.count += 1;
    stageMap.set(name, row);
  }

  return {
    summary: {
      open: open.length,
      overdue: overdue.length,
      dueToday: dueToday.length,
      untouched: untouched.length,
      callsInPeriod: callsInPeriod.length,
      connectedInPeriod: callsInPeriod.filter((call) => call.outcome === "CONNECTED")
        .length,
      movesInPeriod: movesInPeriod.length,
      wonInPeriod: wonLeadIds.size,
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
