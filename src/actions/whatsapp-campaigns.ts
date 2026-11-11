"use server"

import { gate } from "@/lib/setup-gate"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { hasFeature } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { whatsappAudienceSchema } from "@/lib/whatsapp/campaign-rules"
import { changeCampaign, previewCampaign, startCampaign, type Preview } from "@/lib/whatsapp/campaign-service"
import type { TemplateCategory, TemplateContent } from "@/lib/whatsapp/templates"
import type { ActionResult } from "@/actions/auth"
import { numberFor } from "@/lib/whatsapp/routing-service"
import { launchCheck } from "@/lib/whatsapp/readiness"
import { readinessOf } from "@/lib/whatsapp/readiness-service"

async function manager() {
  const context = await requireOrg()
  if (context.membership.role !== "OWNER" && context.membership.role !== "ADMIN") return { error: "Only owners and admins can run WhatsApp campaigns" } as const
  const entitlements = entitlementsOf(context.organization)
  if (!hasFeature(entitlements, "WA_CAMPAIGNS")) return { error: "WhatsApp campaigns are not part of your plan. Ask LeadHub to add them." } as const
  const blocked = await gate(context.organization, ["whatsapp", "template"])
  if (blocked) return { error: blocked.message, setup: blocked.setup } as const
  // Campaigns go out from the campaign number (or a shared or backup one).
  const account = await numberFor(context.organization.id, "CAMPAIGN")
  if (!account || account.status !== "CONNECTED") return { error: !account ? "No WhatsApp number can send campaigns right now. Check your numbers in WhatsApp settings." : account.status === "PAUSED" ? "WhatsApp is paused. Resume it in WhatsApp settings first." : "Connect a WhatsApp number first" } as const
  // The number must be one Meta has been asked about and has not refused, so a campaign does not fail halfway through.
  const launchable = launchCheck(readinessOf(account), account.isTest)
  if (!launchable.ok) return { error: launchable.message, setup: { need: "whatsapp", message: launchable.message, href: "/dashboard/whatsapp/settings", action: "Open WhatsApp settings" } } as const
  return { context, entitlements, account } as const
}

const previewSchema = z.object({ templateId: z.string().min(1), audience: whatsappAudienceSchema })

async function approvedTemplate(organizationId: string, wabaId: string, id: string) {
  const row = await prisma.whatsAppTemplate.findFirst({ where: { id, organizationId, account: { wabaId }, status: "APPROVED" } })
  if (row && (row.content as unknown as TemplateContent).unsupported) return null
  return row ? { id: row.id, name: row.name, language: row.language, category: row.category as TemplateCategory, content: row.content as unknown as TemplateContent } : null
}

export async function previewWhatsAppCampaign(input: unknown): Promise<ActionResult<Preview>> {
  const ready = await manager()
  if ("error" in ready) return { ok: false, message: ready.error, ..."setup" in ready ? { setup: ready.setup } : {} }
  const parsed = previewSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the audience" }
  const { context, entitlements, account } = ready
  const template = await approvedTemplate(context.organization.id, account.wabaId, parsed.data.templateId)
  if (!template) return { ok: false, message: "Choose an approved template" }
  return { ok: true, data: await previewCampaign({ organization: context.organization, entitlements, account, category: template.category, audience: parsed.data.audience }) }
}

const launchSchema = previewSchema.extend({
  name: z.string().trim().min(2, "Give the campaign a name").max(80),
  values: z.record(z.string(), z.string().max(1024)).default({}),
  scheduledAt: z.string().datetime().nullable().default(null),
})

export async function launchWhatsAppCampaign(input: unknown): Promise<ActionResult<{ id: string }>> {
  const ready = await manager()
  if ("error" in ready) return { ok: false, message: ready.error, ..."setup" in ready ? { setup: ready.setup } : {} }
  const parsed = launchSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the campaign" }
  const { context, entitlements, account } = ready
  const template = await approvedTemplate(context.organization.id, account.wabaId, parsed.data.templateId)
  if (!template) return { ok: false, message: "That template is not approved, or was removed" }
  for (const variable of template.content.variables) {
    if (variable.source === "NONE" && !(parsed.data.values[String(variable.index)] ?? "").trim()) return { ok: false, message: `Fill in “${variable.label}”. It is sent to everyone.` }
  }
  const scheduledAt = parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null
  if (scheduledAt && scheduledAt.getTime() < Date.now() + 60_000) return { ok: false, message: "Choose a time at least a minute from now, or send it now." }
  const result = await startCampaign({
    organization: context.organization,
    entitlements,
    userId: context.user.id,
    account,
    template,
    name: parsed.data.name,
    audience: parsed.data.audience,
    values: parsed.data.values,
    scheduledAt,
  })
  if (!result.ok) return { ok: false, message: result.message }
  revalidatePath("/dashboard/whatsapp/campaigns")
  return { ok: true, data: { id: result.id } }
}

export async function changeWhatsAppCampaign(id: string, action: "PAUSE" | "RESUME" | "CANCEL"): Promise<ActionResult> {
  // Pausing or cancelling must always be possible, even when WhatsApp itself is paused, so only the person's role is checked.
  const context = await requireOrg()
  if (context.membership.role !== "OWNER" && context.membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can run WhatsApp campaigns" }
  const result = await changeCampaign(context.organization.id, id, action)
  revalidatePath("/dashboard/whatsapp/campaigns")
  revalidatePath(`/dashboard/whatsapp/campaigns/${id}`)
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}
