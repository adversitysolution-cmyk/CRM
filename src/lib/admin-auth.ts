import "server-only"
import { redirect } from "next/navigation"
import { getSession } from "@/lib/session"

/**
 * Gates every /admin page, layout, Server Action and Route Handler.
 * Regular clients (even org OWNERs) are redirected — isSuperAdmin is a
 * separate, platform-level flag unrelated to any Membership role.
 */
export async function requireSuperAdmin() {
  const session = await getSession()
  if (!session || !session.user.isSuperAdmin || !session.user.active) redirect("/admin/login")
  return session.user
}

/** Same as requireSuperAdmin but returns null instead of redirecting (for API routes). */
export async function getSuperAdminOrNull() {
  const session = await getSession()
  if (!session || !session.user.isSuperAdmin || !session.user.active) return null
  return session.user
}
