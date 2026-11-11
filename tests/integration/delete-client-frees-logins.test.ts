import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"

const marker = `delclient-${Date.now()}`

describe("deleting a client frees its logins", () => {
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: marker } } })
    await prisma.organization.deleteMany({ where: { name: { startsWith: marker } } })
    await prisma.$disconnect()
  })

  it("removes users that only belonged to the workspace, and keeps shared users and super admins", async () => {
    const org = await prisma.organization.create({ data: { name: `${marker}-a`, companyType: "Software" } })
    const other = await prisma.organization.create({ data: { name: `${marker}-b`, companyType: "Software" } })
    const owner = await prisma.user.create({ data: { email: `${marker}-owner@example.test`, name: "Owner", passwordHash: "x" } })
    const shared = await prisma.user.create({ data: { email: `${marker}-shared@example.test`, name: "Shared", passwordHash: "x" } })
    const admin = await prisma.user.create({ data: { email: `${marker}-admin@example.test`, name: "Admin", passwordHash: "x", isSuperAdmin: true } })
    await prisma.membership.createMany({
      data: [
        { organizationId: org.id, userId: owner.id, role: "OWNER" },
        { organizationId: org.id, userId: shared.id, role: "ADMIN" },
        { organizationId: other.id, userId: shared.id, role: "ADMIN" },
        { organizationId: org.id, userId: admin.id, role: "ADMIN" },
      ],
    })
    await prisma.lead.create({ data: { organizationId: org.id, sourceType: "WEBHOOK", sourceName: "Website", name: "Lead", phone: "+910000000001", assignedToId: owner.id } })

    // The same steps deleteClient runs.
    const memberUserIds = (await prisma.membership.findMany({ where: { organizationId: org.id }, select: { userId: true } })).map((m) => m.userId)
    await prisma.$transaction([
      prisma.organization.delete({ where: { id: org.id } }),
      prisma.user.deleteMany({ where: { id: { in: memberUserIds }, isSuperAdmin: false, memberships: { none: {} } } }),
    ])

    expect(await prisma.user.findUnique({ where: { email: `${marker}-owner@example.test` } })).toBeNull()
    expect(await prisma.user.findUnique({ where: { email: `${marker}-shared@example.test` } })).not.toBeNull()
    expect(await prisma.user.findUnique({ where: { email: `${marker}-admin@example.test` } })).not.toBeNull()
    // The email can be used for a new client again.
    await prisma.user.create({ data: { email: `${marker}-owner@example.test`, name: "Owner again", passwordHash: "x" } })
  }, 120_000)
})
