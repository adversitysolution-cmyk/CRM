import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { prisma } from "@/lib/db"
import { moveLeadStage } from "@/lib/move-lead-stage"

// Explicit opt-in: creates and removes only a uniquely named fixture workspace.
describe.skipIf(process.env.RUN_SPRINT6_DB !== "1")("stage assignment transactions", () => {
  const prefix = `sprint6-${randomUUID()}`
  let orgId: string, pipelineId: string, entryId: string, targetId: string, ownerId: string
  let callers: string[] = []
  const userIds: string[] = []
  beforeAll(async () => {
    const org = await prisma.organization.create({ data: { name: prefix, companyType: "OTHER" } })
    orgId = org.id
    for (let i = 0; i < 4; i++) {
      const u = await prisma.user.create({ data: { name: `${prefix}-${i}`, email: `${prefix}-${i}@example.invalid`, passwordHash: "not-a-login-password", memberships: { create: { organizationId: orgId, role: i === 0 ? "OWNER" : "TELECALLER" } } } })
      userIds.push(u.id)
    }
    ownerId = userIds[0]; callers = userIds.slice(1).sort()
    const p = await prisma.pipeline.create({ data: { organizationId: orgId, name: "Test", stages: { create: [{ name: "New", position: 0, isEntryStage: true }, { name: "Qualified", position: 1 }] } }, include: { stages: { orderBy: { position: "asc" } } } })
    pipelineId = p.id; entryId = p.stages[0].id; targetId = p.stages[1].id
  }, 60000)
  beforeEach(async () => {
    await prisma.lead.deleteMany({ where: { organizationId: orgId } })
    await prisma.assignmentRule.deleteMany({ where: { pipelineStageId: targetId } })
    await prisma.pipelineStageRole.deleteMany({ where: { pipelineStageId: targetId } })
    await prisma.user.updateMany({ where: { id: { in: userIds } }, data: { active: true } })
  }, 30000)
  afterAll(async () => {
    if (orgId) await prisma.organization.delete({ where: { id: orgId } })
    await prisma.user.deleteMany({ where: { id: { in: userIds } } })
    await prisma.$disconnect()
  }, 30000)
  const lead = () => prisma.lead.create({ data: { organizationId: orgId, pipelineId, stageId: entryId, sourceType: "API", sourceName: "Sprint 6 test" } })
  const move = (id: string, actorId = ownerId, actorRole: "OWNER" | "TELECALLER" = "OWNER", toStageId = targetId) => prisma.$transaction(tx => moveLeadStage(tx, { organizationId: orgId, actorId, actorRole, leadId: id, toStageId }), { timeout: 60000, maxWait: 60000 })

  it("balances 10 concurrent stage entries across 3 active telecallers", async () => {
    await prisma.assignmentRule.create({ data: { pipelineStageId: targetId, type: "LEAST_LOADED", targetRole: "TELECALLER" } })
    const leads = await Promise.all(Array.from({ length: 10 }, lead))
    await Promise.all(leads.map(l => move(l.id)))
    const counts = await prisma.lead.groupBy({ by: ["assignedToId"], where: { organizationId: orgId }, _count: { _all: true } })
    expect(counts.map(c => c._count._all).sort()).toEqual([3, 3, 4])
    expect(await prisma.leadStageChange.count({ where: { organizationId: orgId } })).toBe(10)
  }, 120000)
  it("persists round-robin and does not advance on a repeated same-stage move", async () => {
    await prisma.assignmentRule.create({ data: { pipelineStageId: targetId, type: "ROLE_ROUND_ROBIN", targetRole: "TELECALLER" } })
    const assignments: (string | null)[] = []
    for (let i = 0; i < 4; i++) {
      const l = await lead(); assignments.push((await move(l.id)).lead.assignedToId); await move(l.id)
    }
    expect(assignments).toEqual([...callers, callers[0]])
    expect(await prisma.leadStageChange.count({ where: { organizationId: orgId } })).toBe(4)
  }, 120000)
  it("assigns a specific user and retains ownership when that user becomes inactive", async () => {
    await prisma.assignmentRule.create({ data: { pipelineStageId: targetId, type: "SPECIFIC_USER", targetUserId: callers[1] } })
    expect((await move((await lead()).id)).lead.assignedToId).toBe(callers[1])
    await prisma.user.update({ where: { id: callers[1] }, data: { active: false } })
    const l = await lead()
    await prisma.lead.update({ where: { id: l.id }, data: { assignedToId: callers[0] } })
    expect((await move(l.id)).lead.assignedToId).toBe(callers[0])
  }, 60000)
  it("rejects unowned leads and restricted stage moves without partial writes", async () => {
    const l = await lead()
    await expect(move(l.id, callers[0], "TELECALLER")).rejects.toThrow("not assigned")
    await prisma.lead.update({ where: { id: l.id }, data: { assignedToId: callers[0] } })
    await prisma.pipelineStageRole.create({ data: { pipelineStageId: targetId, role: "OWNER" } })
    await expect(move(l.id, callers[0], "TELECALLER")).rejects.toThrow("permission")
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).stageId).toBe(entryId)
    expect(await prisma.leadStageChange.count({ where: { leadId: l.id } })).toBe(0)
  }, 60000)
  it("excludes inactive users and closed leads from least-loaded counts", async () => {
    await prisma.assignmentRule.create({ data: { pipelineStageId: targetId, type: "LEAST_LOADED", targetRole: "TELECALLER" } })
    await prisma.user.update({ where: { id: callers[0] }, data: { active: false } })
    const won = await prisma.pipelineStage.create({ data: { pipelineId, name: "Won", position: 2, isWonStage: true } })
    const closed = await lead()
    await prisma.lead.update({ where: { id: closed.id }, data: { stageId: won.id, assignedToId: callers[1] } })
    expect((await move((await lead()).id)).lead.assignedToId).toBe(callers[1])
  }, 60000)
  it("rejects cross-pipeline destinations", async () => {
    const other = await prisma.pipeline.create({ data: { organizationId: orgId, name: "Other", stages: { create: { name: "New", position: 0 } } }, include: { stages: true } })
    await expect(move((await lead()).id, ownerId, "OWNER", other.stages[0].id)).rejects.toThrow("pipeline")
  }, 60000)
})
