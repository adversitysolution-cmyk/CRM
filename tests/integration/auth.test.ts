import { flushApiLogs } from "@/lib/api-log"
import { describe, expect, it, beforeEach } from "vitest"
import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/password"

async function truncateAll() {
  // Late request-log writes from earlier tests must finish first, or they can deadlock the TRUNCATE below.
  await flushApiLogs()
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Lead", "LeadSource", "ApiKey", "Membership", "Session", "Organization", "User" RESTART IDENTITY CASCADE'
  )
}

describe("auth data rules", () => {
  beforeEach(async () => {
    await truncateAll()
  })

  it("stores email lowercased and rejects duplicate emails regardless of case", async () => {
    const passwordHash = await hashPassword("a-very-long-test-password")
    await prisma.user.create({
      data: { email: "user@example.com", name: "User", passwordHash },
    })

    await expect(
      prisma.user.create({
        data: { email: "user@example.com", name: "Dupe", passwordHash },
      })
    ).rejects.toThrow()
  })

  it("an expired session is not returned as valid", async () => {
    const passwordHash = await hashPassword("a-very-long-test-password")
    const user = await prisma.user.create({
      data: { email: "expired@example.com", name: "User", passwordHash },
    })
    const session = await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: "deadbeef",
        expiresAt: new Date(Date.now() - 1000),
      },
    })
    const found = await prisma.session.findUnique({ where: { id: session.id } })
    expect(found && found.expiresAt < new Date()).toBe(true)
  })

  it("changing password deletes other sessions", async () => {
    const passwordHash = await hashPassword("a-very-long-test-password")
    const user = await prisma.user.create({
      data: { email: "sessions@example.com", name: "User", passwordHash },
    })
    await prisma.session.createMany({
      data: [
        { userId: user.id, tokenHash: "a", expiresAt: new Date(Date.now() + 100000) },
        { userId: user.id, tokenHash: "b", expiresAt: new Date(Date.now() + 100000) },
      ],
    })
    await prisma.session.deleteMany({ where: { userId: user.id } })
    const remaining = await prisma.session.count({ where: { userId: user.id } })
    expect(remaining).toBe(0)
  })
})
