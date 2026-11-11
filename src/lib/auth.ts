import "server-only"
import { redirect } from "next/navigation"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/db"
import { sha256Hex } from "@/lib/crypto"
import { cache } from "react"

export async function requireUser() {
  const session = await getSession()
  if (!session) redirect("/login")
  return session.user
}

/**
 * Resolves the logged-in user's organization (first membership) or redirects.
 * MUST be called at the top of every dashboard page, Server Action and Route Handler.
 *
 * Also enforces the two account-level gates that apply before any dashboard
 * data should be reachable: a platform-admin-issued temp password must be
 * changed first, and a suspended (unpaid) org's dashboard is replaced with a
 * paused notice for every member, immediately.
 */
const getRequiredOrg = cache(async () => {
  const session = await getSession()
  if (!session) redirect("/login")
  // The platform team works in the admin console, never inside a client workspace.
  if (session.user.isSuperAdmin) redirect("/admin")
  if (session.user.mustChangePassword) redirect("/set-password")

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id },
    include: { organization: { include: { planVersion: { include: { plan: true } } } } },
    orderBy: { createdAt: "asc" },
  })

  if (!membership) redirect("/onboarding")
  if (membership.organization.subscriptionStatus === "SUSPENDED") redirect("/suspended")

  return {
    user: session.user,
    organization: membership.organization,
    membership,
  }
})

/** Cached per server render so a dashboard layout and its page share one
 * membership lookup instead of paying for the same remote DB round-trip twice. */
export async function requireOrg() {
  return getRequiredOrg()
}

/**
 * Individual workers only get their personal dashboard and assigned-leads queue.
 * Call this at the top of every dashboard page that isn't under /dashboard/calls.
 */
export function requireNonTelecaller(membership: { role: string }) {
  if (membership.role === "TELECALLER" || membership.role === "MEMBER") redirect("/dashboard")
}

/** Same as requireOrg but returns null instead of redirecting (for API routes). */
export async function getOrgOrNull() {
  const session = await getSession()
  if (!session) return null
  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id },
    include: { organization: { include: { planVersion: { include: { plan: true } } } } },
    orderBy: { createdAt: "asc" },
  })
  if (!membership) return null
  return { user: session.user, organization: membership.organization, membership }
}

export type ApiAuthResult =
  | { ok: true; organization: { id: string; name: string; timezone: string }; apiKeyId: string }
  | { ok: false; status: number; error: string; message: string }

/** Authenticates a public API request via Authorization: Bearer or X-API-Key. */
export async function authenticateApiKey(request: Request): Promise<ApiAuthResult> {
  const authHeader = request.headers.get("authorization")
  const apiKeyHeader = request.headers.get("x-api-key")

  let key: string | null = null
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    key = authHeader.slice(7).trim()
  } else if (apiKeyHeader) {
    key = apiKeyHeader.trim()
  }

  if (!key) {
    return { ok: false, status: 401, error: "unauthorized", message: "Missing API key" }
  }

  const keyHash = sha256Hex(key)
  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
    include: { organization: true },
  })

  if (!apiKey || apiKey.revokedAt) {
    return { ok: false, status: 401, error: "unauthorized", message: "Invalid or revoked API key" }
  }

  if (!apiKey.lastUsedAt || Date.now() - apiKey.lastUsedAt.getTime() > 60_000) {
    await prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    })
  }

  return {
    ok: true,
    organization: {
      id: apiKey.organization.id,
      name: apiKey.organization.name,
      timezone: apiKey.organization.timezone,
    },
    apiKeyId: apiKey.id,
  }
}
