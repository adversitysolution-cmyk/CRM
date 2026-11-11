import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireOrg: vi.fn(),
  findUnique: vi.fn(),
  userCreate: vi.fn(),
  membershipCreate: vi.fn(),
  transaction: vi.fn(),
  hashPassword: vi.fn(),
  sendWelcomeEmail: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({ requireOrg: mocks.requireOrg }))
vi.mock("@/lib/password", () => ({ hashPassword: mocks.hashPassword }))
vi.mock("@/lib/mailer", () => ({
  sendWorkspaceAdminWelcomeEmail: mocks.sendWelcomeEmail,
}))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: mocks.findUnique },
    $transaction: mocks.transaction,
  },
}))

import { createWorkspaceAdmin } from "@/actions/workspace-admins"

function adminForm() {
  const form = new FormData()
  form.set("name", "Workspace Administrator")
  form.set("email", "admin@example.com")
  form.set("title", "Sales Manager")
  return form
}

describe("workspace administrator creation", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.hashPassword.mockResolvedValue("password-hash")
    mocks.findUnique.mockResolvedValue(null)
    mocks.sendWelcomeEmail.mockResolvedValue({ ok: true })
    mocks.userCreate.mockResolvedValue({ id: "admin-user" })
    mocks.membershipCreate.mockResolvedValue({ id: "admin-membership" })
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({
        user: { create: mocks.userCreate },
        membership: { create: mocks.membershipCreate },
      }),
    )
  })

  it("rejects an existing administrator trying to create another administrator", async () => {
    mocks.requireOrg.mockResolvedValue({
      organization: { id: "org-1", name: "Example Company" },
      membership: { role: "ADMIN" },
    })

    const result = await createWorkspaceAdmin(null, adminForm())

    expect(result).toEqual({ ok: false, message: "Only the workspace owner can add administrators" })
    expect(mocks.findUnique).not.toHaveBeenCalled()
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it("creates an ADMIN membership with a forced first-login password change for an owner", async () => {
    mocks.requireOrg.mockResolvedValue({
      organization: { id: "org-1", name: "Example Company" },
      membership: { role: "OWNER" },
    })

    const result = await createWorkspaceAdmin(null, adminForm())

    expect(result.ok).toBe(true)
    expect(mocks.userCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "Workspace Administrator",
        email: "admin@example.com",
        passwordHash: "password-hash",
        mustChangePassword: true,
      }),
    })
    expect(mocks.membershipCreate).toHaveBeenCalledWith({
      data: {
        userId: "admin-user",
        organizationId: "org-1",
        role: "ADMIN",
        title: "Sales Manager",
      },
    })
    expect(mocks.sendWelcomeEmail).toHaveBeenCalledOnce()
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard/settings/telecallers")
  })
})
