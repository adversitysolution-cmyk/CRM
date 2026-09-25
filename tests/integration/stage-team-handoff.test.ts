import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { moveLeadStage } from "@/lib/move-lead-stage"
import { getWorkerStageQueue } from "@/lib/queries/calls"

const marker = `handoff-${Date.now()}`
let organizationId: string | undefined
const userIds: string[] = []

afterAll(async () => {
  if (organizationId) await prisma.organization.delete({ where: { id: organizationId } }).catch(() => undefined)
  if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } })
})

describe("stage team ownership handoff", () => {
  it("keeps manual telecaller ownership, then assigns the least-loaded active team member", async () => {
    const organization = await prisma.organization.create({ data: { name: marker, companyType: "Test" } })
    organizationId = organization.id
    const users = await Promise.all([
      prisma.user.create({ data: { name: "Telecaller", email: `${marker}-tele@example.com`, passwordHash: "test" } }),
      prisma.user.create({ data: { name: "Busy member", email: `${marker}-busy@example.com`, passwordHash: "test" } }),
      prisma.user.create({ data: { name: "Free member", email: `${marker}-free@example.com`, passwordHash: "test" } }),
    ])
    userIds.push(...users.map((user) => user.id))
    const [teleMembership, busyMembership, freeMembership] = await Promise.all([
      prisma.membership.create({ data: { organizationId: organization.id, userId: users[0].id, role: "TELECALLER" } }),
      prisma.membership.create({ data: { organizationId: organization.id, userId: users[1].id, role: "MEMBER", title: "IT BD" } }),
      prisma.membership.create({ data: { organizationId: organization.id, userId: users[2].id, role: "MEMBER", title: "IT BD" } }),
    ])
    expect(teleMembership.role).toBe("TELECALLER")
    const team = await prisma.team.create({ data: { organizationId: organization.id, name: "IT Business Development" } })
    await prisma.teamMembership.createMany({ data: [
      { teamId: team.id, membershipId: busyMembership.id },
      { teamId: team.id, membershipId: freeMembership.id },
    ] })
    const pipeline = await prisma.pipeline.create({ data: { organizationId: organization.id, name: "Website Development" } })
    const [newStage, contactedStage, qualifiedStage] = await Promise.all([
      prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "New", position: 0, isEntryStage: true, handlerType: "TELECALLER" } }),
      prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "Contacted", position: 1, handlerType: "TELECALLER" } }),
      prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "Qualified", position: 2, handlerType: "TEAM", handlerTeamId: team.id } }),
    ])
    await prisma.lead.create({ data: { organizationId: organization.id, pipelineId: pipeline.id, stageId: qualifiedStage.id, sourceType: "WEBHOOK", sourceName: "fixture", assignedToId: users[1].id, assignedAt: new Date() } })
    const lead = await prisma.lead.create({ data: { organizationId: organization.id, pipelineId: pipeline.id, stageId: newStage.id, sourceType: "WEBHOOK", sourceName: "fixture", assignedToId: users[0].id, assignedAt: new Date() } })

    const teleMove = await prisma.$transaction((tx) => moveLeadStage(tx, { organizationId: organization.id, actorId: users[0].id, actorRole: "TELECALLER", leadId: lead.id, toStageId: contactedStage.id }))
    expect(teleMove.lead.assignedToId).toBe(users[0].id)

    const teamMove = await prisma.$transaction((tx) => moveLeadStage(tx, { organizationId: organization.id, actorId: users[0].id, actorRole: "TELECALLER", leadId: lead.id, toStageId: qualifiedStage.id }))
    expect(teamMove.lead.assignedToId).toBe(users[2].id)
    const history = await prisma.leadStageChange.findUniqueOrThrow({ where: { id: teamMove.stageChangeId! } })
    expect(history.assignmentTeamName).toBe("IT Business Development")
    expect(history.fromAssigneeName).toBe("Telecaller")
    expect(history.toAssigneeName).toBe("Free member")

    const [telecallerQueue, memberQueue] = await Promise.all([
      getWorkerStageQueue(organization.id, users[0].id, teleMembership.id, "TELECALLER"),
      getWorkerStageQueue(organization.id, users[2].id, freeMembership.id, "MEMBER"),
    ])
    expect(telecallerQueue.stages.map((stage) => stage.name)).toEqual(["New", "Contacted"])
    expect(memberQueue.stages.map((stage) => stage.name)).toEqual(["Qualified"])
    expect(memberQueue.leads.map((item) => item.id)).toContain(lead.id)
  }, 30_000)
})
