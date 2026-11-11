import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { ensureDefaultPipeline } from "@/lib/pipeline"
import { ingestLeads } from "@/lib/ingest"
import { moveLeadStage, StageMoveError } from "@/lib/move-lead-stage"
import { getWorkerStageQueue } from "@/lib/queries/calls"
import { getOwnerReport } from "@/lib/queries/owner-reports"

const marker = `production-flow-${Date.now()}`
const userIds: string[] = []
const organizationIds: string[] = []

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
})

async function user(name: string, suffix: string) {
  const created = await prisma.user.create({
    data: { name, email: `${marker}-${suffix}@example.test`, passwordHash: "qa-only" },
  })
  userIds.push(created.id)
  return created
}

describe("production CRM lifecycle", () => {
  it("keeps tenant data isolated and carries a lead through qualification, team handoff, loss and reporting", async () => {
    const [orgA, orgB] = await Promise.all([
      prisma.organization.create({ data: { name: `${marker}-A`, companyType: "Software", plan: "ENTERPRISE" } }),
      prisma.organization.create({ data: { name: `${marker}-B`, companyType: "CCTV", plan: "ENTERPRISE" } }),
    ])
    organizationIds.push(orgA.id, orgB.id)

    const [owner, telecaller, busyMember, freeMember, outsider] = await Promise.all([
      user("Owner", "owner"),
      user("Telecaller", "tele"),
      user("Busy member", "busy"),
      user("Free member", "free"),
      user("Other tenant", "other"),
    ])

    const [ownerMembership, teleMembership, busyMembership, freeMembership] = await Promise.all([
      prisma.membership.create({ data: { organizationId: orgA.id, userId: owner.id, role: "OWNER" } }),
      prisma.membership.create({ data: { organizationId: orgA.id, userId: telecaller.id, role: "TELECALLER" } }),
      prisma.membership.create({ data: { organizationId: orgA.id, userId: busyMember.id, role: "MEMBER", title: "IT BD" } }),
      prisma.membership.create({ data: { organizationId: orgA.id, userId: freeMember.id, role: "MEMBER", title: "IT BD" } }),
      prisma.membership.create({ data: { organizationId: orgB.id, userId: outsider.id, role: "OWNER" } }),
    ])
    expect(ownerMembership.role).toBe("OWNER")

    const seeded = await prisma.$transaction((tx) => ensureDefaultPipeline(tx, orgA.id))
    await prisma.$transaction((tx) => ensureDefaultPipeline(tx, orgB.id))
    const team = await prisma.team.create({ data: { organizationId: orgA.id, name: "IT Business Development" } })
    await prisma.teamMembership.createMany({
      data: [
        { teamId: team.id, membershipId: busyMembership.id },
        { teamId: team.id, membershipId: freeMembership.id },
      ],
    })

    const newStageId = seeded.stageIdByLegacyValue.get("NEW")!
    const qualifiedStageId = seeded.stageIdByLegacyValue.get("CONTACTED")!
    const wonStageId = seeded.stageIdByLegacyValue.get("CONVERTED")!
    const lostStageId = seeded.stageIdByLegacyValue.get("LOST")!
    await prisma.pipelineStage.update({
      where: { id: qualifiedStageId },
      data: { name: "Qualified", handlerType: "TEAM", handlerTeamId: team.id, requiresQualification: true },
    })
    // Members may only move leads to stages their team handles, so the Lost stage belongs to the team too.
    await prisma.pipelineStage.update({
      where: { id: lostStageId },
      data: { handlerType: "TEAM", handlerTeamId: team.id },
    })

    const source = await prisma.leadSource.create({
      data: { organizationId: orgA.id, type: "WEBHOOK", name: "Website", token: `${marker}-token`, pipelineId: seeded.pipeline.id },
    })
    const firstIngest = await ingestLeads({
      organizationId: orgA.id,
      source,
      payload: { response_id: "qa-1", name: "Production Lead", email: "lead@example.test", phone: "+919900001111" },
    })
    expect(firstIngest).toMatchObject({ created: 1, duplicates: 0 })
    const duplicateDelivery = await ingestLeads({
      organizationId: orgA.id,
      source,
      payload: { response_id: "qa-1", name: "Production Lead", phone: "+919900001111" },
    })
    expect(duplicateDelivery).toMatchObject({ created: 0, duplicates: 1 })

    const leadId = firstIngest.ids[0]
    await prisma.lead.update({ where: { id: leadId }, data: { assignedToId: telecaller.id, assignedAt: new Date() } })
    await prisma.lead.create({
      data: {
        organizationId: orgA.id,
        pipelineId: seeded.pipeline.id,
        stageId: qualifiedStageId,
        sourceType: "WEBHOOK",
        sourceName: "Fixture",
        assignedToId: busyMember.id,
        assignedAt: new Date(),
      },
    })

    await expect(
      prisma.$transaction((tx) => moveLeadStage(tx, {
        organizationId: orgA.id,
        actorId: telecaller.id,
        actorRole: "TELECALLER",
        leadId,
        toStageId: qualifiedStageId,
      })),
    ).rejects.toThrow(StageMoveError)

    await prisma.lead.update({
      where: { id: leadId },
      data: {
        serviceInterest: "Website development",
        budgetRange: "₹5–8 lakh",
        timeline: "This quarter",
        decisionMaker: true,
        qualificationNote: "Budget and authority confirmed",
        qualifiedAt: new Date(),
        qualifiedById: telecaller.id,
      },
    })
    const handoff = await prisma.$transaction((tx) => moveLeadStage(tx, {
      organizationId: orgA.id,
      actorId: telecaller.id,
      actorRole: "TELECALLER",
      leadId,
      toStageId: qualifiedStageId,
    }))
    expect(handoff.lead.assignedToId).toBe(freeMember.id)
    expect(handoff.handoff).toMatchObject({ ownershipTransferred: true, teamName: "IT Business Development" })

    const [assignmentNotice, handoffNotice] = await Promise.all([
      prisma.notification.findFirst({ where: { recipientId: freeMember.id, type: "LEAD_ASSIGNED", organizationId: orgA.id } }),
      prisma.notification.findFirst({ where: { recipientId: telecaller.id, type: "LEAD_HANDOFF", organizationId: orgA.id } }),
    ])
    expect(assignmentNotice?.href).toBe(`/dashboard/calls/${leadId}`)
    expect(handoffNotice).not.toBeNull()

    const [oldQueue, newQueue] = await Promise.all([
      getWorkerStageQueue(orgA.id, telecaller.id, teleMembership.id, "TELECALLER"),
      getWorkerStageQueue(orgA.id, freeMember.id, freeMembership.id, "MEMBER"),
    ])
    expect(oldQueue.leads.some((lead) => lead.id === leadId)).toBe(false)
    expect(newQueue.leads.some((lead) => lead.id === leadId)).toBe(true)

    await expect(
      prisma.$transaction((tx) => moveLeadStage(tx, {
        organizationId: orgB.id,
        actorId: outsider.id,
        actorRole: "OWNER",
        leadId,
        toStageId: newStageId,
      })),
    ).rejects.toThrow("Lead not found")

    await expect(
      prisma.$transaction((tx) => moveLeadStage(tx, {
        organizationId: orgA.id,
        actorId: freeMember.id,
        actorRole: "MEMBER",
        leadId,
        toStageId: lostStageId,
      })),
    ).rejects.toThrow("Choose a reason")

    const lost = await prisma.$transaction((tx) => moveLeadStage(tx, {
      organizationId: orgA.id,
      actorId: freeMember.id,
      actorRole: "MEMBER",
      leadId,
      toStageId: lostStageId,
      lostReason: "BUDGET",
      lostReasonNote: "Revisit next month",
    }))
    expect(lost.lead.lostReason).toBe("BUDGET")
    expect(lost.lead.recycleAt).not.toBeNull()

    const wonLead = await prisma.lead.create({
      data: {
        organizationId: orgA.id,
        pipelineId: seeded.pipeline.id,
        stageId: newStageId,
        sourceId: source.id,
        sourceType: source.type,
        sourceName: source.name,
        name: "Won Lead",
        assignedToId: telecaller.id,
        assignedAt: new Date(),
        value: 800000,
      },
    })
    await prisma.$transaction((tx) => moveLeadStage(tx, {
      organizationId: orgA.id,
      actorId: owner.id,
      actorRole: "OWNER",
      leadId: wonLead.id,
      toStageId: wonStageId,
    }))

    const report = await getOwnerReport(orgA.id, "Asia/Kolkata", {})
    expect(report.summary.total).toBeGreaterThanOrEqual(3)
    expect(report.summary.won).toBe(1)
    expect(report.summary.lost).toBe(1)
    expect(report.summary.wonValue).toBe(800000)
    expect(report.options.members.map((member) => member.id)).toEqual(expect.arrayContaining([telecaller.id, busyMember.id, freeMember.id]))
  }, 45_000)
})
