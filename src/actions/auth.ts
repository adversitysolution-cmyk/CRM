"use server"

import { z } from "zod"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/db"
import { hashPassword, verifyPassword, dummyVerify } from "@/lib/password"
import { createSession, destroySession, destroyAllSessions } from "@/lib/session"
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit"
import { requireUser } from "@/lib/auth"
import { headers } from "next/headers"

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; message?: string; fieldErrors?: Record<string, string[]> }

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(10, "Password must be at least 10 characters"),
})

export async function signUp(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const hdrs = await headers()
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  const limited = rateLimit(`signup:${ip}`, RATE_LIMITS.signup.limit, RATE_LIMITS.signup.windowMs)
  if (!limited.allowed) {
    return { ok: false, message: "Too many signups from this network. Try again later." }
  }

  const { name, email, password } = parsed.data
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return { ok: false, fieldErrors: { email: ["An account with this email already exists"] } }
  }

  const passwordHash = await hashPassword(password)
  const user = await prisma.user.create({ data: { name, email, passwordHash } })
  await createSession(user.id)
  redirect("/onboarding")
}

const logInSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
})

export async function logIn(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = logInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return { ok: false, message: "Invalid email or password" }
  }

  const { email, password } = parsed.data
  const hdrs = await headers()
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  const userAgent = hdrs.get("user-agent")
  const limited = rateLimit(
    `login:${ip}:${email}`,
    RATE_LIMITS.login.limit,
    RATE_LIMITS.login.windowMs
  )
  if (!limited.allowed) {
    return { ok: false, message: "Too many attempts. Try again later." }
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    await dummyVerify()
    await prisma.loginEvent.create({ data: { email, success: false, ip, userAgent } })
    return { ok: false, message: "Invalid email or password" }
  }

  const valid = await verifyPassword(password, user.passwordHash)
  if (!valid) {
    await prisma.loginEvent.create({ data: { userId: user.id, email, success: false, ip, userAgent } })
    return { ok: false, message: "Invalid email or password" }
  }

  if (!user.active) {
    await prisma.loginEvent.create({ data: { userId: user.id, email, success: false, ip, userAgent } })
    return { ok: false, message: "This account has been disabled. Contact your workspace admin." }
  }

  await prisma.loginEvent.create({ data: { userId: user.id, email, success: true, ip, userAgent } })
  await createSession(user.id)

  if (user.mustChangePassword) redirect("/set-password")

  const membership = await prisma.membership.findFirst({ where: { userId: user.id } })
  if (!membership) redirect("/onboarding")
  redirect(membership.role === "TELECALLER" ? "/dashboard/calls" : "/dashboard")
}

const setPasswordSchema = z
  .object({
    newPassword: z.string().min(10, "Password must be at least 10 characters"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

/**
 * Completes a forced first-login password change (admin-onboarded accounts
 * only get here via a temp password). The session already proves they know
 * the temp password, so no re-entry of it is required — just a new one.
 */
export async function completeForcedPasswordChange(
  _prev: unknown,
  formData: FormData
): Promise<ActionResult> {
  const user = await requireUser()
  if (!user.mustChangePassword) redirect("/dashboard")

  const parsed = setPasswordSchema.safeParse({
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const passwordHash = await hashPassword(parsed.data.newPassword)
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: false },
  })
  await destroyAllSessions(user.id)
  await createSession(user.id)

  const membership = await prisma.membership.findFirst({ where: { userId: user.id } })
  if (!membership) redirect("/onboarding")
  redirect(membership.role === "TELECALLER" ? "/dashboard/calls" : "/dashboard")
}

export async function logOut() {
  await destroySession()
  redirect("/login")
}
