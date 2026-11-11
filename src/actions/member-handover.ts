"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireOrg } from "@/lib/auth"
import { handOverMember, previewHandover, type HandoverPreview } from "@/lib/member-handover"
import type { ActionResult } from "@/actions/auth"

async function manager() {
  const context = await requireOrg()
  return context.membership.role === "OWNER" || context.membership.role === "ADMIN" ? context : null
}

/** What leaving would move for one team member. Owners and admins only. */
export async function loadHandoverPreview(userId: string): Promise<ActionResult<HandoverPreview>> {
  const context = await manager()
  if (!context) return { ok: false, message: "Only owners and admins can do this" }
  const preview = await previewHandover(context.organization.id, userId)
  return preview ? { ok: true, data: preview } : { ok: false, message: "Team member not found" }
}

const schema = z.object({
  userId: z.string().min(1),
  leads: z.discriminatedUnion("mode", [z.object({ mode: z.literal("PERSON"), toUserId: z.string().min(1) }), z.object({ mode: z.literal("SPREAD") }), z.object({ mode: z.literal("POOL") })]),
  numberToUserId: z.string().min(1).nullable(),
  deactivate: z.boolean(),
})

/** A team member is leaving: move their open leads and their WhatsApp number, and switch them off. Owners and admins only. */
export async function handOverTeamMember(input: unknown): Promise<ActionResult<{ moved: number; summary: string }>> {
  const context = await manager()
  if (!context) return { ok: false, message: "Only owners and admins can do this" }
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the choices and try again" }
  const result = await handOverMember({ organizationId: context.organization.id, fromUserId: parsed.data.userId, actorId: context.user.id, leads: parsed.data.leads, numberToUserId: parsed.data.numberToUserId, deactivate: parsed.data.deactivate })
  if (!result.ok) return { ok: false, message: result.message }
  revalidatePath("/dashboard/settings/telecallers")
  revalidatePath("/dashboard/leads")
  revalidatePath("/dashboard/whatsapp/settings")
  const where = result.perPerson.length ? result.perPerson.map((person) => `${person.count} to ${person.name}`).join(", ") : "none given an owner yet"
  return { ok: true, data: { moved: result.moved, summary: `${result.moved} open lead${result.moved === 1 ? "" : "s"} moved (${where}).` } }
}
