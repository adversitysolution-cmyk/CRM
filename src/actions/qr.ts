"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { generateChannelCode } from "@/lib/product-finder-service"
import { validateQrDestination } from "@/lib/qr-destination"
import type { ActionResult } from "@/actions/auth"

const MAX_CHANNELS = 50

async function requireManager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}
const DENIED = { ok: false as const, message: "Only owners and admins can manage QR codes" }

const channelSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Give it a name, like Store window").max(80, "Keep the name under 80 characters"),
  typeId: z.string().nullable().default(null),
  intro: z.string().trim().max(300, "Keep the welcome line under 300 characters").default(""),
  status: z.enum(["ACTIVE", "PAUSED"]).default("ACTIVE"),
})

/** Creates or edits a place where a QR code is shown. The code in its address never changes, so a printed poster keeps working. */
export async function saveQrChannel(input: unknown): Promise<ActionResult<{ id: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const { organization, user } = context
  const parsed = channelSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the details and try again" }
  const data = parsed.data
  const type = data.typeId ? await prisma.productType.findFirst({ where: { id: data.typeId, organizationId: organization.id }, select: { id: true } }) : null
  if (data.typeId && !type) return { ok: false, message: "That product type was not found" }

  if (data.id) {
    const done = await prisma.qrChannel.updateMany({ where: { id: data.id, organizationId: organization.id }, data: { name: data.name, typeId: type?.id ?? null, intro: data.intro, status: data.status } })
    if (done.count === 0) return { ok: false, message: "QR code not found" }
    revalidatePath("/dashboard/qr")
    return { ok: true, data: { id: data.id } }
  }
  if ((await prisma.qrChannel.count({ where: { organizationId: organization.id } })) >= MAX_CHANNELS) return { ok: false, message: `You can have up to ${MAX_CHANNELS} QR codes` }
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await prisma.qrChannel.create({ data: { organizationId: organization.id, name: data.name, typeId: type?.id ?? null, intro: data.intro, status: data.status, code: generateChannelCode(), createdById: user.id }, select: { id: true } })
      revalidatePath("/dashboard/qr")
      return { ok: true, data: { id: created.id } }
    } catch (error) {
      // Only a clash on the random code is worth another try.
      if (!(error instanceof Error) || !error.message.includes("Unique constraint")) throw error
    }
  }
  return { ok: false, message: "Could not make a code. Try again" }
}

const dynamicSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(80),
  destinationUrl: z.string().trim().min(1).max(2048),
  status: z.enum(["ACTIVE", "PAUSED"]).default("ACTIVE"),
})

export async function saveDynamicQr(input: unknown): Promise<ActionResult<{ id: string }>> {
  const context = await requireManager()
  if (!context) return DENIED
  const parsed = dynamicSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the details" }
  const data = parsed.data
  const checked = validateQrDestination(data.destinationUrl)
  if (!checked.ok) return { ok: false, message: checked.message }
  if (data.id) {
    const updated = await prisma.qrChannel.updateMany({
      where: { id: data.id, organizationId: context.organization.id, destinationUrl: { not: null } },
      data: { name: data.name, destinationUrl: checked.url, status: data.status },
    })
    if (!updated.count) return { ok: false, message: "Dynamic QR code not found" }
    revalidatePath("/dashboard/qr")
    revalidatePath(`/dashboard/qr/${data.id}`)
    return { ok: true, data: { id: data.id } }
  }
  if (await prisma.qrChannel.count({ where: { organizationId: context.organization.id } }) >= MAX_CHANNELS) return { ok: false, message: `You can have up to ${MAX_CHANNELS} QR codes` }
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await prisma.qrChannel.create({ data: { organizationId: context.organization.id, name: data.name, destinationUrl: checked.url, status: data.status, code: generateChannelCode(), createdById: context.user.id }, select: { id: true } })
      revalidatePath("/dashboard/qr")
      return { ok: true, data: { id: created.id } }
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes("Unique constraint")) throw error
    }
  }
  return { ok: false, message: "Could not make a code. Try again" }
}
