import { cookies } from "next/headers"
import { cache } from "react"
import { prisma } from "@/lib/db"
import { randomToken, sha256Hex } from "@/lib/crypto"
import { SESSION_COOKIE } from "@/lib/session-cookie"
import { env } from "@/lib/env"

export { SESSION_COOKIE }
const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000
const EXTEND_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000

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
  if (!session || session.expiresAt < new Date()) return null

  if (session.expiresAt.getTime() - Date.now() < EXTEND_THRESHOLD_MS) {
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS)
    await prisma.session.update({
      where: { id: session.id },
      data: { expiresAt },
    })
    const store2 = await cookies()
    store2.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: new URL(env.APP_URL).protocol === "https:",
      expires: expiresAt,
    })
  }

  return session
})
