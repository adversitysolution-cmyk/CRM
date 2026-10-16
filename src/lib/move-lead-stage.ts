import "server-only";
import { addDays } from "date-fns";
import type { LeadLostReason, MemberRole, Prisma } from "@prisma/client";
import { deriveLegacyStage } from "@/lib/stage";
import { isLeadQualified } from "@/lib/qualification";
import { telecallerStageIds } from "@/lib/stage-access";

export class StageMoveError extends Error {}

async function chooseTeamMember(
  tx: Prisma.TransactionClient,
  organizationId: string,
  teamId: string,
) {
  const memberships = await tx.teamMembership.findMany({
    where: {
      teamId,
      team: { organizationId, active: true },
      membership: { organizationId, role: "MEMBER", user: { active: true } },
    },
    select: {
      membership: {
        select: { userId: true, user: { select: { name: true } } },
      },
    },
  });
  if (memberships.length === 0) return null;

  const userIds = memberships.map((row) => row.membership.userId);
  const openLeads = await tx.lead.findMany({
    where: {
      organizationId,
      assignedToId: { in: userIds },
      OR: [
        { pipelineStage: { isWonStage: false, isLostStage: false } },
        {
          stageId: null,
          stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] },
        },
      ],
    },
    select: { assignedToId: true, assignedAt: true },
  });
  const workload = new Map(
    userIds.map((id) => [id, { count: 0, lastAssignedAt: 0 }]),
  );
  for (const item of openLeads) {
    if (!item.assignedToId) continue;
    const current = workload.get(item.assignedToId);
    if (!current) continue;
    current.count += 1;
    current.lastAssignedAt = Math.max(
      current.lastAssignedAt,
      item.assignedAt?.getTime() ?? 0,
    );
  }
  return memberships
    .map((row) => ({
      userId: row.membership.userId,
      name: row.membership.user.name,
      ...workload.get(row.membership.userId)!,
    }))
    .sort(
      (a, b) =>
        a.count - b.count ||
        a.lastAssignedAt - b.lastAssignedAt ||
        a.userId.localeCompare(b.userId),
    )[0];
}

/** Lock before reading the lead so concurrent moves cannot write stale history or assignments. */
export async function moveLeadStage(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    actorId: string;
    actorRole: MemberRole;
    leadId: string;
    toStageId: string;
    /** Required whenever toStageId resolves to a lost stage — see the check below. */
    lostReason?: LeadLostReason;
    lostReasonNote?: string;
  },
) {
  const [org] = await tx.$queryRaw<{ reconnectIntervalDays: number; recycleIntervalDays: number }[]>`
    SELECT "reconnectIntervalDays", "recycleIntervalDays" FROM "Organization" WHERE id = ${input.organizationId} FOR UPDATE
  `;
  if (!org) throw new StageMoveError("Organization not found");
  const lead = await tx.lead.findFirst({
    where: { id: input.leadId, organizationId: input.organizationId },
    include: {
      pipelineStage: true,
      assignedTo: { select: { id: true, name: true } },
    },
  });
  if (
    !lead ||
    (!["OWNER", "ADMIN"].includes(input.actorRole) &&
      lead.assignedToId !== input.actorId)
  ) {
    throw new StageMoveError("Lead not found or not assigned to you");
  }
  const stage = await tx.pipelineStage.findFirst({
    where: {
      id: input.toStageId,
      pipeline: { organizationId: input.organizationId },
    },
    include: { handlerTeam: { select: { id: true, name: true } } },
  });
  if (!stage || (lead.pipelineId && stage.pipelineId !== lead.pipelineId))
    throw new StageMoveError("Choose a stage in this lead's pipeline");
  if (input.actorRole === "TELECALLER" && lead.stageId !== stage.id && lead.pipelineId) {
    const pipelineStages = await tx.pipelineStage.findMany({
      where: { pipelineId: lead.pipelineId },
      select: { id: true, position: true, handlerType: true, isWonStage: true, isLostStage: true },
    });
    if (!telecallerStageIds(pipelineStages, lead.stageId).has(stage.id))
      throw new StageMoveError("This stage is handled by someone else in this pipeline, so you can't move the lead there");
  }
  if (input.actorRole === "MEMBER" && lead.stageId !== stage.id) {
    const teams = await tx.teamMembership.findMany({
      where: { membership: { userId: input.actorId, organizationId: input.organizationId } },
      select: { teamId: true },
    });
    const handledByTheirTeam = stage.handlerType === "TEAM" && !!stage.handlerTeamId && teams.some((team) => team.teamId === stage.handlerTeamId);
    if (!handledByTheirTeam)
      throw new StageMoveError("This stage is not handled by your team, so you can't move the lead there");
  }
  if (stage.isLostStage && !input.lostReason)
    throw new StageMoveError("Choose a reason for losing this lead");
  if (stage.requiresQualification && !isLeadQualified(lead))
    throw new StageMoveError("Complete qualification (service interest, budget, timeline, decision-maker) before moving this lead here");
  if (lead.stageId === stage.id)
    return {
      lead,
      stageChangeId: null,
      handoff: {
        ownershipTransferred: false,
        toStageName: stage.name,
        toAssigneeName: lead.assignedTo?.name ?? null,
        teamName: stage.handlerTeam?.name ?? null,
      },
    };
  let assignedToId = lead.assignedToId;
  let assignedAt = lead.assignedAt;
  let assigneeName = lead.assignedTo?.name ?? null;
  let assignmentTeamName: string | null = null;

  if (stage.handlerType === "TELECALLER") {
    const currentTelecaller = assignedToId
      ? await tx.membership.findFirst({
          where: {
            organizationId: input.organizationId,
            userId: assignedToId,
            role: "TELECALLER",
            user: { active: true },
          },
          select: { userId: true },
        })
      : null;
    if (!currentTelecaller) {
      assignedToId = null;
      assignedAt = null;
      assigneeName = null;
    }
  } else if (stage.handlerType === "TEAM") {
    if (!stage.handlerTeam)
      throw new StageMoveError(
        "This stage needs an active team before leads can enter it",
      );
    assignmentTeamName = stage.handlerTeam.name;
    const currentInTeam = assignedToId
      ? await tx.teamMembership.findFirst({
          where: {
            teamId: stage.handlerTeam.id,
            membership: {
              organizationId: input.organizationId,
              userId: assignedToId,
              role: "MEMBER",
              user: { active: true },
            },
          },
          select: { id: true },
        })
      : null;
    if (!currentInTeam) {
      const selected = await chooseTeamMember(
        tx,
        input.organizationId,
        stage.handlerTeam.id,
      );
      if (!selected)
        throw new StageMoveError(
          `${stage.handlerTeam.name} has no active members to receive this lead`,
        );
      assignedToId = selected.userId;
      assignedAt = new Date();
      assigneeName = selected.name;
    }
  }

  const updated = await tx.lead.update({
    where: { id: lead.id },
    data: {
      stageId: stage.id,
      pipelineId: stage.pipelineId,
      stage: deriveLegacyStage(stage),
      convertedAt: stage.isWonStage ? new Date() : null,
      reconnectAt: stage.isWonStage ? addDays(new Date(), org.reconnectIntervalDays) : null,
      lostReason: stage.isLostStage ? input.lostReason : null,
      lostReasonNote: stage.isLostStage ? input.lostReasonNote ?? null : null,
      recycleAt: stage.isLostStage ? addDays(new Date(), org.recycleIntervalDays) : null,
      // A fresh stage entry gets a fresh SLA clock — the escalation cron
      // only ever sets this, so it must be cleared here on the way out.
      slaBreachedAt: null,
      assignedToId,
      assignedAt,
    },
  });
  const stageChange = await tx.leadStageChange.create({
    data: {
      organizationId: input.organizationId,
      leadId: lead.id,
      changedById: input.actorId,
      fromStageName: lead.pipelineStage?.name ?? null,
      toStageName: stage.name,
      fromAssigneeName: lead.assignedTo?.name ?? null,
      toAssigneeName: assigneeName,
      assignmentTeamName,
    },
  });
  if (assignedToId && lead.assignedToId !== assignedToId) {
    await tx.notification.create({
      data: {
        recipientId: assignedToId,
        organizationId: input.organizationId,
        type: "LEAD_ASSIGNED",
        priority: "IMPORTANT",
        title: "Lead assigned to you",
        body: `${lead.name ?? "A lead"} entered ${stage.name}${assignmentTeamName ? ` for ${assignmentTeamName}` : ""}.`,
        href: `/dashboard/calls/${lead.id}`,
        dedupeKey: `stage-assignment:${stageChange.id}:${assignedToId}`,
      },
    });
  }
  if (input.actorId !== assignedToId && lead.assignedToId === input.actorId) {
    await tx.notification.create({
      data: {
        recipientId: input.actorId,
        organizationId: input.organizationId,
        type: "LEAD_HANDOFF",
        title: "Lead handed off",
        body: `${lead.name ?? "The lead"} moved to ${stage.name}${assigneeName ? ` and was assigned to ${assigneeName}` : ""}.`,
        href: "/dashboard",
        dedupeKey: `stage-handoff:${stageChange.id}:${input.actorId}`,
      },
    });
  }
  return {
    lead: updated,
    stageChangeId: stageChange.id,
    handoff: {
      ownershipTransferred: lead.assignedToId !== assignedToId,
      toStageName: stage.name,
      toAssigneeName: assigneeName,
      teamName: assignmentTeamName,
    },
  };
}
