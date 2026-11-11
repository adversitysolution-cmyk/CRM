"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { newTrackingKey, parseDomains } from "@/lib/site-tracking-rules"
import type { ActionResult } from "@/actions/auth"

/** Which websites may report visits. The first time, this also creates the key for the snippet. An empty list switches tracking off. */
export async function saveTrackingDomains(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can change website tracking" }
  const parsed = parseDomains(String(formData.get("domains") ?? ""))
  if (!parsed.ok) return { ok: false, message: `“${parsed.bad}” is not a website address. Use something like technest.in` }
  await prisma.organization.update({
    where: { id: organization.id },
    data: { trackingDomains: parsed.domains, ...(parsed.domains.length && !organization.trackingKey ? { trackingKey: newTrackingKey() } : {}) },
  })
  revalidatePath("/dashboard/website")
  return { ok: true }
}

/** A new key stops the old snippet from reporting. For when the key has been copied somewhere it should not be. */
export async function rotateTrackingKey(): Promise<ActionResult> {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can change website tracking" }
  await prisma.organization.update({ where: { id: organization.id }, data: { trackingKey: newTrackingKey() } })
  revalidatePath("/dashboard/website")
  return { ok: true }
}
