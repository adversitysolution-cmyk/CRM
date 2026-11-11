import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { POST as runSlaEscalation } from "@/app/api/cron/sla-escalation/route"
import { POST as runSubscriptionReminders } from "@/app/api/cron/subscription-reminders/route"

const marker = `notification-cron-${Date.now()}`
const userIds: string[] = []
const organizationIds: string[] = []
const previousSecret = process.env.CRON_SECRET

beforeAll(() => {
  process.env.CRON_SECRET = "qa-cron-secret"
})

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  process.env.CRON_SECRET = previousSecret
})

async function createUser(name: string, suffix: string, isSuperAdmin = false) {
  const user = await prisma.user.create({
    data: { name, email: `${marker}-${suffix}@example.test`, passwordHash: "qa", isSuperAdmin },
  })
  userIds.push(user.id)
  return user
}

function authorizedRequest(path: string) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { authorization: "Bearer qa-cron-secret" },
  })
}

describe("notification cron delivery", () => {
  it("rejects unauthenticated cron requests", async () => {
    const response = await runSlaEscalation(new Request("http://localhost/api/cron/sla-escalation", { method: "POST" }))
    expect(response.status).toBe(401)
  })

  it("creates one SLA escalation per stage entry for the assignee and managers", async () => {
    const organization = await prisma.organization.create({ data: { name: marker, companyType: "Software" } })
    organizationIds.push(organization.id)
    const [owner, admin, worker] = await Promise.all([
      createUser("Owner", "owner"),
      createUser("Admin", "admin"),
      createUser("Worker", "worker"),
    ])
    await prisma.membership.createMany({ data: [
      { organizationId: organization.id, userId: owner.id, role: "OWNER" },
      { organizationId: organization.id, userId: admin.id, role: "ADMIN" },
      { organizationId: organization.id, userId: worker.id, role: "TELECALLER" },
    ] })
    const pipeline = await prisma.pipeline.create({ data: { organizationId: organization.id, name: "Sales" } })
    const stage = await prisma.pipelineStage.create({ data: { pipelineId: pipeline.id, name: "New", position: 0, isEntryStage: true, slaHours: 1 } })
    const lead = await prisma.lead.create({ data: {
      organizationId: organization.id,
      sourceType: "WEBHOOK",
      sourceName: "QA",
      name: "Overdue lead",
      pipelineId: pipeline.id,
      stageId: stage.id,
      assignedToId: worker.id,
      assignedAt: new Date(Date.now() - 3 * 3_600_000),
      receivedAt: new Date(Date.now() - 3 * 3_600_000),
    } })

    const first = await runSlaEscalation(authorizedRequest("/api/cron/sla-escalation"))
    expect(await first.json()).toMatchObject({ ok: true, breached: 1 })
    const recipients = await prisma.notification.findMany({ where: { organizationId: organization.id, type: "SLA_BREACHED" }, select: { recipientId: true } })
    expect(recipients.map((row) => row.recipientId).sort()).toEqual([owner.id, admin.id, worker.id].sort())
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).slaBreachedAt).not.toBeNull()

    const second = await runSlaEscalation(authorizedRequest("/api/cron/sla-escalation"))
    expect(await second.json()).toMatchObject({ ok: true, breached: 0 })
    expect(await prisma.notification.count({ where: { organizationId: organization.id, type: "SLA_BREACHED" } })).toBe(3)
  })

  it("notifies owners before renewal and marks expired subscriptions past due", async () => {
    const [owner, platformAdmin] = await Promise.all([
      createUser("Renewal Owner", "renewal-owner"),
      createUser("Platform Admin", "platform", true),
    ])
    const organization = await prisma.organization.create({ data: {
      name: `${marker}-renewal`,
      companyType: "Software",
      subscriptionEndsAt: new Date(Date.now() - 86_400_000),
      subscriptionStatus: "ACTIVE",
    } })
    organizationIds.push(organization.id)
    await prisma.membership.create({ data: { organizationId: organization.id, userId: owner.id, role: "OWNER" } })

    const response = await runSubscriptionReminders(authorizedRequest("/api/cron/subscription-reminders"))
    expect(response.status).toBe(200)
    expect((await prisma.organization.findUniqueOrThrow({ where: { id: organization.id } })).subscriptionStatus).toBe("PAST_DUE")
    expect(await prisma.notification.count({ where: { recipientId: owner.id, type: "SUBSCRIPTION_EXPIRED" } })).toBe(1)
    expect(await prisma.notification.count({ where: { recipientId: platformAdmin.id, type: "CLIENT_SUBSCRIPTION_OVERDUE" } })).toBe(1)
  })
})
