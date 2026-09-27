"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { hashPassword } from "@/lib/password"
import { randomBytes } from "node:crypto"
import { sendMail } from "@/lib/mailer"
import { escapeHtml } from "@/lib/html"
import type { ActionResult } from "@/actions/auth"

function requireStaffManager(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") {
    throw new Error("Only workspace owners and admins can manage telecallers")
  }
}

function generatePassword(): string {
  return randomBytes(12).toString("base64url")
}

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  role: z.enum(["TELECALLER", "MEMBER"]),
  title: z.string().trim().max(80).optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]).optional(),
  teamId: z.string().optional(),
}).superRefine((value, ctx) => {
  if (value.role === "MEMBER" && !value.title) ctx.addIssue({ code: "custom", path: ["title"], message: "Title is required for members" })
  if (value.role === "MEMBER" && !value.teamId) ctx.addIssue({ code: "custom", path: ["teamId"], message: "Choose a business team" })
})

export type CreateTelecallerResult = ActionResult<{ email: string; password: string; emailed: boolean }>

export async function createTelecaller(
  _prev: unknown,
  formData: FormData
): Promise<CreateTelecallerResult> {
  const { organization, membership } = await requireOrg()
  requireStaffManager(membership.role)

  const parsed = createSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role") || "TELECALLER",
    title: formData.get("title") || undefined,
    gender: formData.get("gender") || undefined,
    teamId: formData.get("teamId") || undefined,
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }
  const { name, email, role, title, gender, teamId } = parsed.data

  if (role === "MEMBER") {
    const team = await prisma.team.findFirst({ where: { id: teamId!, organizationId: organization.id, active: true } })
    if (!team) return { ok: false, fieldErrors: { teamId: ["Choose an active business team"] } }
  }

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return { ok: false, fieldErrors: { email: ["An account with this email already exists"] } }
  }

  const password = generatePassword()
  const passwordHash = await hashPassword(password)

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { name, email, passwordHash } })
    const createdMembership = await tx.membership.create({
      data: { userId: user.id, organizationId: organization.id, role, title: title || null, gender: gender || null },
    })
    if (role === "MEMBER") await tx.teamMembership.create({ data: { teamId: teamId!, membershipId: createdMembership.id } })
  })

  const roleLabel = role === "TELECALLER" ? "a telecaller" : title ? `a team member (${title})` : "a team member"
  const smtpConfigured = Boolean(process.env.SMTP_HOST)
  if (smtpConfigured) {
    const loginUrl = `${process.env.APP_URL}/login`
    await sendMail({
      to: email,
      subject: `You've been added as ${roleLabel} on ${organization.name}`,
      text: `Hi ${name},\n\nYou've been added as ${roleLabel} for ${organization.name} on LeadHub.\n\nSign in at ${process.env.APP_URL}/login\nEmail: ${email}\nPassword: ${password}\n\nPlease change your password after signing in.`,
      html: `<p>Hi ${escapeHtml(name)},</p><p>You've been added as ${escapeHtml(roleLabel)} for <strong>${escapeHtml(organization.name)}</strong> on LeadHub.</p><p>Sign in at <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a></p><p>Email: ${escapeHtml(email)}<br/>Password: <code>${escapeHtml(password)}</code></p><p>Please change your password after signing in.</p>`,
    })
  }

  revalidatePath("/dashboard/settings/telecallers")
  return { ok: true, data: { email, password, emailed: smtpConfigured } }
}

const toggleSchema = z.object({ userId: z.string().min(1) })

export async function setTelecallerActive(
  userId: string,
  active: boolean
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  requireStaffManager(membership.role)

  const parsed = toggleSchema.safeParse({ userId })
  if (!parsed.success) return { ok: false, message: "Invalid request" }

  const target = await prisma.membership.findFirst({
    where: { userId: parsed.data.userId, organizationId: organization.id, role: { in: ["TELECALLER", "MEMBER"] } },
  })
  if (!target) return { ok: false, message: "Telecaller not found" }

  await prisma.user.update({ where: { id: parsed.data.userId }, data: { active } })
  if (!active) {
    await prisma.session.deleteMany({ where: { userId: parsed.data.userId } })
  }

  revalidatePath("/dashboard/settings/telecallers")
  return { ok: true }
}
