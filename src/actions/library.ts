"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { getStorage } from "@/lib/storage"
import { quickReplySchema } from "@/lib/quick-replies"
import type { ActionResult } from "@/actions/auth"

async function requireManager() {
  const ctx = await requireOrg()
  if (ctx.membership.role !== "OWNER" && ctx.membership.role !== "ADMIN") return null
  return ctx
}
const NOT_ALLOWED = { ok: false as const, message: "Only owners and admins can change this" }

export async function saveQuickReply(input: { id?: string; title: string; body: string }): Promise<ActionResult> {
  const ctx = await requireManager()
  if (!ctx) return NOT_ALLOWED
  const parsed = quickReplySchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the reply and try again" }
  try {
    if (input.id) {
      const done = await prisma.quickReply.updateMany({ where: { id: input.id, organizationId: ctx.organization.id }, data: { title: parsed.data.title, body: parsed.data.body } })
      if (done.count === 0) return { ok: false, message: "Reply not found" }
    } else {
      await prisma.quickReply.create({ data: { organizationId: ctx.organization.id, title: parsed.data.title, body: parsed.data.body, createdById: ctx.user.id } })
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, message: "You already have a reply with that title" }
    throw error
  }
  revalidatePath("/dashboard/whatsapp/replies")
  return { ok: true }
}

export async function setQuickReplyActive(id: string, active: boolean): Promise<ActionResult> {
  const ctx = await requireManager()
  if (!ctx) return NOT_ALLOWED
  await prisma.quickReply.updateMany({ where: { id, organizationId: ctx.organization.id }, data: { active } })
  revalidatePath("/dashboard/whatsapp/replies")
  return { ok: true }
}

export async function deleteQuickReply(id: string): Promise<ActionResult> {
  const ctx = await requireManager()
  if (!ctx) return NOT_ALLOWED
  await prisma.quickReply.deleteMany({ where: { id, organizationId: ctx.organization.id } })
  revalidatePath("/dashboard/whatsapp/replies")
  return { ok: true }
}

const fileEditSchema = z.object({ id: z.string().min(1), title: z.string().trim().min(2, "Give the file a short title").max(80), description: z.string().trim().max(200) })

export async function updateLibraryFile(input: z.input<typeof fileEditSchema>): Promise<ActionResult> {
  const ctx = await requireManager()
  if (!ctx) return NOT_ALLOWED
  const parsed = fileEditSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the details and try again" }
  await prisma.libraryFile.updateMany({ where: { id: parsed.data.id, organizationId: ctx.organization.id }, data: { title: parsed.data.title, description: parsed.data.description } })
  revalidatePath("/dashboard/whatsapp/library")
  return { ok: true }
}

/** Takes a file out of the library. Links already sent for it stop working, so an outdated price list cannot keep circulating. */
export async function removeLibraryFile(id: string): Promise<ActionResult> {
  const ctx = await requireManager()
  if (!ctx) return NOT_ALLOWED
  const file = await prisma.libraryFile.findFirst({ where: { id, organizationId: ctx.organization.id }, select: { key: true } })
  if (!file) return { ok: false, message: "File not found" }
  await prisma.libraryFile.update({ where: { id }, data: { archivedAt: new Date() } })
  await getStorage().remove(file.key).catch(() => undefined)
  revalidatePath("/dashboard/whatsapp/library")
  return { ok: true }
}
