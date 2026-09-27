"use server"

import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { hashPassword } from "@/lib/password"
import { sendWorkspaceAdminWelcomeEmail } from "@/lib/mailer"
import type { ActionResult } from "@/actions/auth"

const createWorkspaceAdminSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  title: z.string().trim().max(80).optional(),
})

export type CreateWorkspaceAdminResult = ActionResult<{
  email: string
  password: string
  emailed: boolean
}>

function generatePassword() {
  return randomBytes(12).toString("base64url")
}

export async function createWorkspaceAdmin(
  _previous: unknown,
  formData: FormData,
): Promise<CreateWorkspaceAdminResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER") {
    return { ok: false, message: "Only the workspace owner can add administrators" }
  }

  const parsed = createWorkspaceAdminSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    title: formData.get("title") || undefined,
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const { name, email, title } = parsed.data
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return { ok: false, fieldErrors: { email: ["An account with this email already exists"] } }
  }

  const password = generatePassword()
  const passwordHash = await hashPassword(password)

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { name, email, passwordHash, mustChangePassword: true },
    })
    await tx.membership.create({
      data: {
        userId: user.id,
        organizationId: organization.id,
        role: "ADMIN",
        title: title || null,
      },
    })
  })

  const emailResult = await sendWorkspaceAdminWelcomeEmail({
    to: email,
    name,
    orgName: organization.name,
    tempPassword: password,
    loginUrl: `${process.env.APP_URL}/login`,
  })

  revalidatePath("/dashboard/settings/telecallers")
  return {
    ok: true,
    data: { email, password, emailed: emailResult.ok },
  }
}

export async function setWorkspaceAdminActive(
  userId: string,
  active: boolean,
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER") {
    return { ok: false, message: "Only the workspace owner can manage administrators" }
  }

  const administrator = await prisma.membership.findFirst({
    where: {
      organizationId: organization.id,
      userId,
      role: "ADMIN",
      user: { isSuperAdmin: false },
    },
    select: { userId: true },
  })
  if (!administrator) return { ok: false, message: "Administrator not found" }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: administrator.userId }, data: { active } })
    if (!active) {
      await tx.session.deleteMany({ where: { userId: administrator.userId } })
    }
  })

  revalidatePath("/dashboard/settings/telecallers")
  return { ok: true }
}
