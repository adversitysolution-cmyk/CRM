import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireOrg: vi.fn(),
  deleteLeadForOrg: vi.fn(),
  generateApiKey: vi.fn(),
  prisma: {
    apiKey: { create: vi.fn(), updateMany: vi.fn() },
    pipeline: { findFirst: vi.fn() },
    leadSource: { create: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
    membership: { findFirst: vi.fn() },
  },
}))

vi.mock("@/lib/auth", () => ({ requireOrg: mocks.requireOrg }))
vi.mock("@/lib/queries/leads", () => ({ deleteLeadForOrg: mocks.deleteLeadForOrg }))
vi.mock("@/lib/api-keys", () => ({ generateApiKey: mocks.generateApiKey }))
vi.mock("@/lib/db", () => ({ prisma: mocks.prisma }))
vi.mock("@/lib/ingest", () => ({ ingestLeads: vi.fn() }))
vi.mock("@/lib/meta", () => ({ validateMetaPage: vi.fn(), subscribePageToLeadgen: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("next/navigation", () => ({ redirect: vi.fn() }))

import { createApiKey, revokeApiKey } from "@/actions/api-keys"
import { deleteLead } from "@/actions/leads"
import { createSource, deleteSource, sendTestLead } from "@/actions/sources"

describe("workspace mutation role guards", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireOrg.mockResolvedValue({
      organization: { id: "org-1" },
      membership: { role: "MEMBER" },
    })
  })

  it("blocks workers from creating and revoking API keys", async () => {
    await expect(createApiKey(null, new FormData())).rejects.toThrow(/owners and admins/i)
    await expect(revokeApiKey("key-1")).rejects.toThrow(/owners and admins/i)
    expect(mocks.prisma.apiKey.create).not.toHaveBeenCalled()
    expect(mocks.prisma.apiKey.updateMany).not.toHaveBeenCalled()
  })

  it("blocks workers from creating, deleting, and testing sources", async () => {
    await expect(createSource(null, new FormData())).rejects.toThrow(/owners and admins/i)
    await expect(deleteSource("source-1")).rejects.toThrow(/owners and admins/i)
    await expect(sendTestLead("source-1")).rejects.toThrow(/owners and admins/i)
    expect(mocks.prisma.leadSource.create).not.toHaveBeenCalled()
    expect(mocks.prisma.leadSource.deleteMany).not.toHaveBeenCalled()
  })

  it("blocks workers from deleting leads", async () => {
    await expect(deleteLead("lead-1")).resolves.toEqual({
      ok: false,
      message: "Only owners and admins can delete leads",
    })
    expect(mocks.deleteLeadForOrg).not.toHaveBeenCalled()
  })
})
