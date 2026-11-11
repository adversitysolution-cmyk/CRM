"use server"

import { cleanReviewUrl } from "@/lib/after-sales-rules"
import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { hashPassword, verifyPassword } from "@/lib/password"
import { destroyAllSessions } from "@/lib/session"
import { COMPANY_TYPES } from "@/lib/company-types"
import type { ActionResult } from "@/actions/auth"

const orgSchema = z.object({
  name: z.string().trim().min(2).max(80),
  companyType: z.enum(COMPANY_TYPES),
  timezone: z.string().min(1),
  businessDescription: z.string().trim().max(1000).optional(),
})

export async function updateOrganization(
  _prev: unknown,
  formData: FormData
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    return { ok: false, message: "Only owners and admins can edit company settings" }
  }

  const parsed = orgSchema.safeParse({
    name: formData.get("name"),
    companyType: formData.get("companyType"),
    timezone: formData.get("timezone"),
    businessDescription: formData.get("businessDescription") || undefined,
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  await prisma.organization.update({
    where: { id: organization.id },
    data: {
      name: parsed.data.name,
      companyType: parsed.data.companyType,
      timezone: parsed.data.timezone,
      businessDescription: parsed.data.businessDescription ?? null,
    },
  })

  revalidatePath("/dashboard/settings")
  revalidatePath("/dashboard")
  return { ok: true }
}

const profileSchema = z.object({
  name: z.string().trim().min(1).max(120),
})

export async function updateProfile(
  _prev: unknown,
  formData: FormData
): Promise<ActionResult> {
  const { user } = await requireOrg()
  const parsed = profileSchema.safeParse({ name: formData.get("name") })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  await prisma.user.update({ where: { id: user.id }, data: { name: parsed.data.name } })
  revalidatePath("/dashboard/settings")
  return { ok: true }
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Required"),
    newPassword: z.string().min(10, "Password must be at least 10 characters"),
    confirmPassword: z.string().min(1, "Required"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

export async function changePassword(
  _prev: unknown,
  formData: FormData
): Promise<ActionResult> {
  const { user } = await requireOrg()
  const parsed = passwordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  const dbUser = await prisma.user.findUnique({ where: { id: user.id } })
  if (!dbUser) return { ok: false, message: "User not found" }

  const valid = await verifyPassword(parsed.data.currentPassword, dbUser.passwordHash)
  if (!valid) {
    return { ok: false, fieldErrors: { currentPassword: ["Current password is incorrect"] } }
  }

  const passwordHash = await hashPassword(parsed.data.newPassword)
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } })
  await destroyAllSessions(user.id)

  return { ok: true }
}

const quotationSettingsSchema = z.object({
  quotationTermsText: z.string().trim().max(2000).optional(),
  quotationValidityDays: z.coerce.number().int().min(1).max(365),
})

/** Printed on every quotation PDF footer / used to compute its "Valid until" date — see src/lib/pdf/quotation-pdf.tsx. */
export async function updateQuotationSettings(
  _prev: unknown,
  formData: FormData
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    return { ok: false, message: "Only owners and admins can edit quotation settings" }
  }

  const parsed = quotationSettingsSchema.safeParse({
    quotationTermsText: formData.get("quotationTermsText") || undefined,
    quotationValidityDays: formData.get("quotationValidityDays") || 15,
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }

  await prisma.organization.update({
    where: { id: organization.id },
    data: {
      quotationTermsText: parsed.data.quotationTermsText ?? null,
      quotationValidityDays: parsed.data.quotationValidityDays,
    },
  })

  revalidatePath("/dashboard/settings")
  return { ok: true }
}

const reconnectSettingsSchema = z.object({
  reconnectIntervalDays: z.coerce.number().int().min(1).max(730),
  recycleIntervalDays: z.coerce.number().int().min(1).max(730),
  dormantAfterDays: z.coerce.number().int().min(0).max(730),
  reviewUrl: z.string().trim().max(500).default(""),
})

/** How long a won/lost lead sits before the reconnect/recycle-leads crons re-enter it into the pipeline — see src/lib/move-lead-stage.ts. */
export async function updateReconnectSettings(
  _prev: unknown,
  formData: FormData
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    return { ok: false, message: "Only owners and admins can edit retention settings" }
  }

  const parsed = reconnectSettingsSchema.safeParse({
    reconnectIntervalDays: formData.get("reconnectIntervalDays") || 90,
    recycleIntervalDays: formData.get("recycleIntervalDays") || 30,
    dormantAfterDays: formData.get("dormantAfterDays") ?? 90,
    reviewUrl: formData.get("reviewUrl") ?? "",
  })
  if (!parsed.success) return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  const reviewUrl = cleanReviewUrl(parsed.data.reviewUrl)
  if (parsed.data.reviewUrl.trim() && !reviewUrl) return { ok: false, fieldErrors: { reviewUrl: ["Enter a web address starting with https://"] } }

  await prisma.organization.update({
    where: { id: organization.id },
    data: {
      reconnectIntervalDays: parsed.data.reconnectIntervalDays,
      recycleIntervalDays: parsed.data.recycleIntervalDays,
      dormantAfterDays: parsed.data.dormantAfterDays,
      reviewUrl,
    },
  })

  revalidatePath("/dashboard/settings")
  return { ok: true }
}
