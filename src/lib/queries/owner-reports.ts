import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatDateInZone, resolveDateRange } from "@/lib/timezone";
import { leadHealthWhere, type LeadHealth } from "@/lib/lead-health";

export type OwnerReportFilters = {
  from?: string | null;
  to?: string | null;
  pipeline?: string | null;
  source?: string | null;
  campaign?: string | null;
  team?: string | null;
  member?: string | null;
  outcome?: "open" | "won" | "lost" | null;
  health?: LeadHealth | null;
};

export type OwnerReport = Awaited<ReturnType<typeof getOwnerReport>>;

function number(value: Prisma.Decimal | null | undefined) {
  return value == null ? 0 : Number(value);
}

function quotationTotal(quotation: {
  taxRate: Prisma.Decimal | null;
  discount: Prisma.Decimal | null;
  lines: { quantity: number; unitPrice: Prisma.Decimal }[];
}) {
  const subtotal = quotation.lines.reduce(
    (sum, line) => sum + line.quantity * number(line.unitPrice),
    0,
  );
  const discounted = Math.max(0, subtotal - number(quotation.discount));
  return discounted + discounted * (number(quotation.taxRate) / 100);
}

function average(values: number[]) {
  return values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : 0;
}

function round(value: number, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function days(ms: number) {
  return round(ms / 86_400_000, 1);
}

function isWon(lead: {
  stage: string;
  pipelineStage: { isWonStage: boolean; isLostStage: boolean } | null;
}) {
  return lead.pipelineStage?.isWonStage ?? lead.stage === "CONVERTED";
}

function isLost(lead: {
  stage: string;
  pipelineStage: { isWonStage: boolean; isLostStage: boolean } | null;
}) {
  return (
    lead.pipelineStage?.isLostStage ??
    ["LOST", "NOT_INTERESTED"].includes(lead.stage)
  );
}

function buildWhere(
  organizationId: string,
  timeZone: string,
  filters: OwnerReportFilters,
): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = { organizationId };
  const conditions: Prisma.LeadWhereInput[] = [];
  const range = resolveDateRange(filters.from, filters.to, timeZone);
  if (range.gte || range.lt) where.receivedAt = range;
  if (filters.pipeline) where.pipelineId = filters.pipeline;
  if (filters.source) where.sourceId = filters.source;
  if (filters.campaign) where.campaignId = filters.campaign;
  if (filters.member) {
    conditions.push({
      OR: [
        { assignedToId: filters.member },
        { callLogs: { some: { calledById: filters.member } } },
        { stageChanges: { some: { changedById: filters.member } } },
      ],
    });
  }
  if (filters.team) {
    where.assignedTo = {
      memberships: {
        some: {
          organizationId,
          teamMemberships: { some: { teamId: filters.team } },
        },
      },
    };
  }
  if (filters.outcome === "won") conditions.push({ pipelineStage: { isWonStage: true } });
  if (filters.outcome === "lost") conditions.push({ pipelineStage: { isLostStage: true } });
  if (filters.outcome === "open") {
    conditions.push({
      OR: [
        { pipelineStage: { is: { isWonStage: false, isLostStage: false } } },
        {
          stageId: null,
          stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] },
        },
      ],
    });
  }
  if (filters.health) conditions.push(leadHealthWhere(filters.health));
  if (conditions.length) where.AND = conditions;
  return where;
}

export async function getOwnerReport(
  organizationId: string,
  timeZone: string,
  filters: OwnerReportFilters,
) {
  const where = buildWhere(organizationId, timeZone, filters);
  const activityRange = resolveDateRange(filters.from, filters.to, timeZone);
  const [leads, pipelines, sources, campaigns, memberships, teams, activityCalls, activityMoves] =
    await Promise.all([
      prisma.lead.findMany({
        relationLoadStrategy: "join",
        where,
        include: {
          pipeline: { select: { id: true, name: true } },
          pipelineStage: {
            select: {
              id: true,
              pipelineId: true,
              name: true,
              color: true,
              position: true,
              isEntryStage: true,
              isWonStage: true,
              isLostStage: true,
            },
          },
          source: { select: { id: true, name: true } },
          campaign: { select: { id: true, name: true } },
          assignedTo: { select: { id: true, name: true } },
          callLogs: {
            select: { calledById: true, outcome: true, createdAt: true },
            orderBy: { createdAt: "asc" },
          },
          messages: { select: { createdAt: true } },
          notes: { select: { createdAt: true } },
          stageChanges: {
            select: {
              changedById: true,
              fromStageName: true,
              toStageName: true,
              createdAt: true,
            },
            orderBy: { createdAt: "asc" },
          },
          payments: { select: { amount: true, receivedAt: true } },
          quotations: {
            select: {
              id: true,
              number: true,
              status: true,
              createdAt: true,
              taxRate: true,
              discount: true,
              lines: { select: { quantity: true, unitPrice: true } },
            },
            orderBy: { createdAt: "desc" },
          },
          meetings: { select: { scheduledAt: true, status: true } },
        },
        orderBy: { receivedAt: "desc" },
      }),
      prisma.pipeline.findMany({
        where: { organizationId },
        select: {
          id: true,
          name: true,
          stages: {
            select: {
              id: true,
              name: true,
              color: true,
              position: true,
              isEntryStage: true,
              isWonStage: true,
              isLostStage: true,
            },
            orderBy: { position: "asc" },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.leadSource.findMany({
        where: { organizationId },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.campaign.findMany({
        where: { organizationId },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.membership.findMany({
        relationLoadStrategy: "join",
        where: { organizationId, role: { in: ["TELECALLER", "MEMBER"] } },
        select: {
          role: true,
          title: true,
          user: { select: { id: true, name: true, active: true } },
          teamMemberships: {
            select: { team: { select: { id: true, name: true } } },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.team.findMany({
        where: { organizationId },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.callLog.findMany({
        where: { organizationId, createdAt: activityRange },
        select: { calledById: true, outcome: true },
      }),
      prisma.leadStageChange.findMany({
        where: { organizationId, createdAt: activityRange },
        select: {
          changedById: true,
          toStageName: true,
          lead: { select: { id: true, pipelineId: true, value: true } },
        },
      }),
    ]);

  const failedAutomations = await prisma.automationDispatchLog.count({
    where: { organizationId, status: "FAILED", lead: { is: where } },
  });

  const now = new Date();
  const won = leads.filter(isWon);
  const lost = leads.filter(isLost);
  const open = leads.filter((lead) => !isWon(lead) && !isLost(lead));
  const closed = won.length + lost.length;
  const totalValue = (items: typeof leads) =>
    items.reduce((sum, lead) => sum + number(lead.value), 0);
  const paymentTotal = leads.reduce(
    (sum, lead) =>
      sum +
      lead.payments.reduce(
        (paymentSum, payment) => paymentSum + number(payment.amount),
        0,
      ),
    0,
  );
  const quotedValue = leads.reduce((sum, lead) => {
    const latest = lead.quotations.find(
      (quotation) => quotation.status !== "DECLINED",
    );
    return sum + (latest ? quotationTotal(latest) : 0);
  }, 0);
  const firstResponseMinutes = leads.flatMap((lead) => {
    const first = lead.callLogs[0]?.createdAt;
    return first
      ? [Math.max(0, (first.getTime() - lead.receivedAt.getTime()) / 60_000)]
      : [];
  });
  const salesCycleDays = won.flatMap((lead) =>
    lead.convertedAt
      ? [
          Math.max(
            0,
            days(lead.convertedAt.getTime() - lead.receivedAt.getTime()),
          ),
        ]
      : [],
  );

  const stageByPipelineAndName = new Map<
    string,
    { id: string; position: number; isWonStage: boolean; isLostStage: boolean }
  >();
  for (const pipeline of pipelines) {
    for (const stage of pipeline.stages) {
      stageByPipelineAndName.set(`${pipeline.id}:${stage.name}`, stage);
    }
  }

  const stageMetrics = pipelines.flatMap((pipeline) =>
    pipeline.stages.map((stage) => {
      const pipelineLeads = leads.filter(
        (lead) => lead.pipelineId === pipeline.id,
      );
      const current = pipelineLeads.filter((lead) => lead.stageId === stage.id);
      let entered = 0;
      let progressed = 0;
      const durations: number[] = [];

      for (const lead of pipelineLeads) {
        const visits = new Set<number>();
        if (stage.isEntryStage) visits.add(stage.position);
        for (const change of lead.stageChanges) {
          const visited = stageByPipelineAndName.get(
            `${pipeline.id}:${change.toStageName}`,
          );
          if (visited) visits.add(visited.position);
        }
        if (visits.has(stage.position)) {
          entered += 1;
          if ([...visits].some((position) => position > stage.position))
            progressed += 1;
        }

        let activeStageName =
          pipeline.stages.find((candidate) => candidate.isEntryStage)?.name ??
          pipeline.stages[0]?.name;
        let activeSince = lead.receivedAt;
        for (const change of lead.stageChanges) {
          if (activeStageName === stage.name)
            durations.push(change.createdAt.getTime() - activeSince.getTime());
          activeStageName = change.toStageName;
          activeSince = change.createdAt;
        }
        if (activeStageName === stage.name)
          durations.push(now.getTime() - activeSince.getTime());
      }

      return {
        id: stage.id,
        pipelineId: pipeline.id,
        pipelineName: pipeline.name,
        name: stage.name,
        color: stage.color,
        position: stage.position,
        isWonStage: stage.isWonStage,
        isLostStage: stage.isLostStage,
        currentLeads: current.length,
        currentValue: totalValue(current),
        entered,
        progressed,
        progressionRate: entered ? round((progressed / entered) * 100) : 0,
        averageDays: durations.length ? days(average(durations)) : 0,
      };
    }),
  );

  const sourceMap = new Map<string, typeof leads>();
  for (const lead of leads) {
    const key = lead.source?.name ?? lead.sourceName;
    sourceMap.set(key, [...(sourceMap.get(key) ?? []), lead]);
  }
  const sourcePerformance = [...sourceMap.entries()]
    .map(([name, items]) => {
      const sourceWon = items.filter(isWon);
      const sourceLost = items.filter(isLost);
      const sourceOpen = items.filter((lead) => !isWon(lead) && !isLost(lead));
      const sourceClosed = sourceWon.length + sourceLost.length;
      const responses = items.flatMap((lead) => {
        const first = lead.callLogs[0]?.createdAt;
        return first
          ? [(first.getTime() - lead.receivedAt.getTime()) / 60_000]
          : [];
      });
      return {
        name,
        leads: items.length,
        open: sourceOpen.length,
        won: sourceWon.length,
        lost: sourceLost.length,
        winRate: sourceClosed
          ? round((sourceWon.length / sourceClosed) * 100)
          : 0,
        openValue: totalValue(sourceOpen),
        wonValue: totalValue(sourceWon),
        averageResponseMinutes: round(average(responses)),
      };
    })
    .sort((a, b) => b.leads - a.leads);

  const campaignMap = new Map<string, typeof leads>();
  for (const lead of leads) {
    const key = lead.campaign?.name ?? "No campaign";
    campaignMap.set(key, [...(campaignMap.get(key) ?? []), lead]);
  }
  const campaignPerformance = [...campaignMap.entries()]
    .map(([name, items]) => {
      const campaignWon = items.filter(isWon);
      const campaignLost = items.filter(isLost);
      const campaignOpen = items.filter(
        (lead) => !isWon(lead) && !isLost(lead),
      );
      const campaignClosed = campaignWon.length + campaignLost.length;
      return {
        name,
        leads: items.length,
        open: campaignOpen.length,
        won: campaignWon.length,
        lost: campaignLost.length,
        winRate: campaignClosed
          ? round((campaignWon.length / campaignClosed) * 100)
          : 0,
        openValue: totalValue(campaignOpen),
        wonValue: totalValue(campaignWon),
      };
    })
    .sort((a, b) => b.leads - a.leads);

  const wonStageNames = new Set(
    pipelines.flatMap((pipeline) =>
      pipeline.stages
        .filter((stage) => stage.isWonStage)
        .map((stage) => `${pipeline.id}:${stage.name}`),
    ),
  );
  const memberPerformance = memberships.map((membership) => {
    const assigned = leads.filter(
      (lead) => lead.assignedToId === membership.user.id,
    );
    const assignedOpen = assigned.filter(
      (lead) => !isWon(lead) && !isLost(lead),
    );
    const actorCalls = activityCalls.filter((call) => call.calledById === membership.user.id);
    const actorChanges = activityMoves.filter((change) => change.changedById === membership.user.id);
    const wonChanges = actorChanges.filter((change) =>
      change.lead.pipelineId
        ? wonStageNames.has(`${change.lead.pipelineId}:${change.toStageName}`)
        : false,
    );
    const wonByLead = new Map(wonChanges.map((change) => [change.lead.id, change.lead]));
    return {
      userId: membership.user.id,
      name: membership.user.name,
      role: membership.role,
      title: membership.title,
      active: membership.user.active,
      teamNames: membership.teamMemberships.map((item) => item.team.name),
      assigned: assigned.length,
      open: assignedOpen.length,
      openValue: totalValue(assignedOpen),
      calls: actorCalls.length,
      connected: actorCalls.filter((call) => call.outcome === "CONNECTED")
        .length,
      connectionRate: actorCalls.length
        ? round(
            (actorCalls.filter((call) => call.outcome === "CONNECTED").length /
              actorCalls.length) *
              100,
          )
        : 0,
      stageMoves: actorChanges.length,
      wonMoves: wonByLead.size,
      wonValue: [...wonByLead.values()].reduce((sum, lead) => sum + number(lead.value), 0),
    };
  });

  const teamPerformance = teams.map((team) => {
    const userIds = new Set(
      memberships
        .filter((membership) =>
          membership.teamMemberships.some((item) => item.team.id === team.id),
        )
        .map((membership) => membership.user.id),
    );
    const items = leads.filter(
      (lead) => lead.assignedToId && userIds.has(lead.assignedToId),
    );
    const teamWon = items.filter(isWon);
    const teamLost = items.filter(isLost);
    const teamOpen = items.filter((lead) => !isWon(lead) && !isLost(lead));
    const teamClosed = teamWon.length + teamLost.length;
    const teamWonByLead = new Map(
      activityMoves
        .filter((change) =>
          userIds.has(change.changedById) &&
          change.lead.pipelineId &&
          wonStageNames.has(`${change.lead.pipelineId}:${change.toStageName}`),
        )
        .map((change) => [change.lead.id, change.lead]),
    );
    return {
      id: team.id,
      name: team.name,
      members: userIds.size,
      assigned: items.length,
      open: teamOpen.length,
      won: teamWon.length,
      lost: teamLost.length,
      winRate: teamClosed ? round((teamWon.length / teamClosed) * 100) : 0,
      openValue: totalValue(teamOpen),
      wonValue: totalValue(teamWon),
      achievedWon: teamWonByLead.size,
      achievedWonValue: [...teamWonByLead.values()].reduce((sum, lead) => sum + number(lead.value), 0),
    };
  });

  const attentionLeads = open
    .map((lead) => {
      const activityDates = [
        lead.receivedAt,
        ...lead.callLogs.map((item) => item.createdAt),
        ...lead.messages.map((item) => item.createdAt),
        ...lead.notes.map((item) => item.createdAt),
        ...lead.stageChanges.map((item) => item.createdAt),
      ];
      const lastActivityAt = new Date(
        Math.max(...activityDates.map((date) => date.getTime())),
      );
      const noFirstResponse =
        lead.callLogs.length === 0 &&
        now.getTime() - lead.receivedAt.getTime() > 86_400_000;
      const overdueFollowUp = Boolean(
        lead.nextFollowUpAt && lead.nextFollowUpAt < now,
      );
      const stale = now.getTime() - lastActivityAt.getTime() > 3 * 86_400_000;
      return {
        id: lead.id,
        name: lead.name ?? "Unnamed lead",
        pipelineName: lead.pipeline?.name ?? "Legacy pipeline",
        stageName: lead.pipelineStage?.name ?? lead.stage,
        assigneeName: lead.assignedTo?.name ?? "Unassigned",
        lastActivityAt: lastActivityAt.toISOString(),
        reasons: [
          noFirstResponse ? "No first response" : null,
          overdueFollowUp ? "Follow-up overdue" : null,
          stale ? "No activity for 3+ days" : null,
        ].filter(Boolean) as string[],
      };
    })
    .filter((lead) => lead.reasons.length)
    .sort((a, b) => a.lastActivityAt.localeCompare(b.lastActivityAt));

  const awaitingQuotationResponse = leads.reduce(
    (count, lead) =>
      count +
      (lead.quotations.some((quotation) =>
        ["SENT", "NEGOTIATION"].includes(quotation.status),
      )
        ? 1
        : 0),
    0,
  );
  const missedMeetings = leads.reduce(
    (count, lead) =>
      count +
      lead.meetings.filter(
        (meeting) =>
          meeting.status === "SCHEDULED" && meeting.scheduledAt < now,
      ).length,
    0,
  );

  const trendMap = new Map<
    string,
    { date: string; leads: number; open: number; won: number; lost: number }
  >();
  for (const lead of leads) {
    const date = formatDateInZone(lead.receivedAt, timeZone);
    const row = trendMap.get(date) ?? {
      date,
      leads: 0,
      open: 0,
      won: 0,
      lost: 0,
    };
    row.leads += 1;
    if (isWon(lead)) row.won += 1;
    else if (isLost(lead)) row.lost += 1;
    else row.open += 1;
    trendMap.set(date, row);
  }

  return {
    filters,
    options: {
      pipelines: pipelines.map(({ id, name }) => ({ id, name })),
      sources,
      campaigns,
      teams,
      members: memberships.map((membership) => ({
        id: membership.user.id,
        name: membership.user.name,
        role: membership.role,
      })),
    },
    summary: {
      total: leads.length,
      open: open.length,
      won: won.length,
      lost: lost.length,
      winRate: closed ? round((won.length / closed) * 100) : 0,
      openValue: totalValue(open),
      wonValue: totalValue(won),
      quotedValue,
      paymentTotal,
      outstandingValue: Math.max(0, totalValue(won) - paymentTotal),
      averageResponseMinutes: round(average(firstResponseMinutes)),
      averageSalesCycleDays: round(average(salesCycleDays)),
    },
    trend: [...trendMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    stageMetrics,
    sourcePerformance,
    campaignPerformance,
    teamPerformance,
    memberPerformance,
    attention: {
      noFirstResponse: attentionLeads.filter((lead) =>
        lead.reasons.includes("No first response"),
      ).length,
      overdueFollowUps: attentionLeads.filter((lead) =>
        lead.reasons.includes("Follow-up overdue"),
      ).length,
      stale: attentionLeads.filter((lead) =>
        lead.reasons.includes("No activity for 3+ days"),
      ).length,
      awaitingQuotationResponse,
      missedMeetings,
      failedAutomations,
      leads: attentionLeads.slice(0, 50),
    },
    leads: leads.map((lead) => ({
      id: lead.id,
      receivedAt: lead.receivedAt.toISOString(),
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      sourceName: lead.source?.name ?? lead.sourceName,
      campaignName: lead.campaign?.name ?? null,
      pipelineName: lead.pipeline?.name ?? null,
      stageName: lead.pipelineStage?.name ?? lead.stage,
      outcome: isWon(lead) ? "Won" : isLost(lead) ? "Lost" : "Open",
      assigneeName: lead.assignedTo?.name ?? null,
      value: number(lead.value),
      payments: lead.payments.reduce(
        (sum, payment) => sum + number(payment.amount),
        0,
      ),
    })),
  };
}
