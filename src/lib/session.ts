import { cookies } from "next/headers"
import { cache } from "react"
import { prisma } from "@/lib/db"
import { randomToken, sha256Hex } from "@/lib/crypto"
import { SESSION_COOKIE } from "@/lib/session-cookie"
import { env } from "@/lib/env"

export { SESSION_COOKIE }
const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000
/** A session that has not been used for this long is signed out, even inside the 30-day lifetime. */
export const IDLE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000
/** How often "last used" is written back, so ordinary requests do not each write to the database. */
const LAST_SEEN_WRITE_MS = 60 * 60 * 1000

export async function createSession(userId: string) {
  const token = randomToken(32)
  const tokenHash = sha256Hex(token)
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS)
  await prisma.session.create({
    data: { userId, tokenHash, expiresAt },
  })
  const store = await cookies()
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: new URL(env.APP_URL).protocol === "https:",
    expires: expiresAt,
  })
  return token
}

export async function destroySession() {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (token) {
    const tokenHash = sha256Hex(token)
    await prisma.session.deleteMany({ where: { tokenHash } })
  }
  store.delete(SESSION_COOKIE)
}

/** Deletes every session for a user (used when the password changes). */
export async function destroyAllSessions(userId: string) {
  await prisma.session.deleteMany({ where: { userId } })
}

export const getSession = cache(async () => {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (!token) return null

  const tokenHash = sha256Hex(token)
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  })
  const now = new Date()
  if (!session || !session.user.active || session.expiresAt < now) return null
  const lastSeen = session.lastSeenAt ?? session.createdAt
  if (now.getTime() - lastSeen.getTime() > IDLE_TIMEOUT_MS) {
    await prisma.session.deleteMany({ where: { id: session.id } }).catch(() => undefined)
    return null
  }
  if (now.getTime() - lastSeen.getTime() > LAST_SEEN_WRITE_MS) {
    await prisma.session.updateMany({ where: { id: session.id }, data: { lastSeenAt: now } }).catch(() => undefined)
  }

  return session
})
