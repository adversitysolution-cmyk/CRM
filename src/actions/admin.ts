"use server"

import { z } from "zod"
import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { verifyPassword, dummyVerify } from "@/lib/password"
import { createSession, destroySession } from "@/lib/session"
import { requireSuperAdmin } from "@/lib/admin-auth"
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit"
import { sendAccountDeletedEmail } from "@/lib/mailer"
import type { ActionResult } from "@/actions/auth"

const adminLogInSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
})

export async function adminLogIn(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = adminLogInSchema.safeParse({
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

  const limited = rateLimit(`admin-login:${ip}:${email}`, RATE_LIMITS.login.limit, RATE_LIMITS.login.windowMs)
  if (!limited.allowed) {
    return { ok: false, message: "Too many attempts. Try again later." }
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || !user.isSuperAdmin) {
    await dummyVerify()
    if (user) {
      await prisma.loginEvent.create({ data: { userId: user.id, email, success: false, ip, userAgent } })
    }
    return { ok: false, message: "Invalid email or password" }
  }

  const valid = await verifyPassword(password, user.passwordHash)
  if (!valid) {
    await prisma.loginEvent.create({ data: { userId: user.id, email, success: false, ip, userAgent } })
    return { ok: false, message: "Invalid email or password" }
  }

  await prisma.loginEvent.create({ data: { userId: user.id, email, success: true, ip, userAgent } })
  await createSession(user.id)
  redirect("/admin")
}

export async function adminLogOut() {
  await destroySession()
  redirect("/admin/login")
}

const deleteSchema = z.object({
  organizationId: z.string().min(1),
  confirmName: z.string().min(1),
})

export async function adminDeleteOrganization(
  _prev: unknown,
  formData: FormData
): Promise<ActionResult> {
  const admin = await requireSuperAdmin()

  const parsed = deleteSchema.safeParse({
    organizationId: formData.get("organizationId"),
    confirmName: formData.get("confirmName"),
  })
  if (!parsed.success) {
    return { ok: false, message: "Invalid request" }
  }

  const { organizationId, confirmName } = parsed.data

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      memberships: {
        where: { role: "OWNER" },
        take: 1,
        include: { user: { select: { email: true } } },
      },
    },
  })

  if (!org) {
    return { ok: false, message: "Client not found" }
  }

  if (confirmName.trim() !== org.name) {
    return { ok: false, message: "Client name did not match. Nothing was deleted." }
  }

  const ownerEmail = org.memberships[0]?.user.email ?? null

  if (ownerEmail) {
    await sendAccountDeletedEmail(ownerEmail, org.name)
  }

  await prisma.$transaction([
    prisma.adminAuditLog.create({
      data: {
        adminUserId: admin.id,
        action: "ORG_DELETED",
        targetOrgId: org.id,
        targetOrgName: org.name,
        targetOrgEmail: ownerEmail,
      },
    }),
    prisma.organization.delete({ where: { id: organizationId } }),
  ])

  revalidatePath("/admin/clients")
  revalidatePath("/admin")
  redirect("/admin/clients")
}
