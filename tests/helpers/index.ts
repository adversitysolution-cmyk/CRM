import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/password"
import { randomToken } from "@/lib/crypto"
import { generateApiKey } from "@/lib/api-keys"
import type { SourceType } from "@prisma/client"

let counter = 0
function unique(prefix: string) {
  counter += 1
  return `${prefix}-${Date.now()}-${counter}`
}

/** Creates a user, an organization and an OWNER membership for integration tests. */
export async function createOrg(overrides?: { timezone?: string; companyType?: string }) {
  const email = `${unique("user")}@example.com`
  const passwordHash = await hashPassword("a-very-long-test-password")
  const user = await prisma.user.create({
    data: { email, name: "Test User", passwordHash },
  })
  const organization = await prisma.organization.create({
    data: {
      name: unique("Test Co"),
      companyType: overrides?.companyType ?? "Software / SaaS",
      timezone: overrides?.timezone ?? "UTC",
    },
  })
  await prisma.membership.create({
    data: { userId: user.id, organizationId: organization.id, role: "OWNER" },
  })
  return { user, organization }
}

export async function createSource(organizationId: string, type: SourceType = "WEBHOOK") {
  return prisma.leadSource.create({
    data: {
      organizationId,
      type,
      name: unique("Source"),
      token: randomToken(32),
    },
  })
}

export async function createApiKey(organizationId: string) {
  const generated = generateApiKey()
  const key = await prisma.apiKey.create({
    data: {
      organizationId,
      name: unique("Key"),
      prefix: generated.prefix,
      keyHash: generated.keyHash,
    },
  })
  return { key, fullKey: generated.fullKey }
}

export function makeRequest(
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) {
  return new Request(url, init)
}
