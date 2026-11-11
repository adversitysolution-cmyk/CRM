"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { authoriseLead } from "@/lib/whatsapp/lead-send"
import { logLeadEvent } from "@/lib/lead-events"
import { checkPhone, countryForTimeZone } from "@/lib/phone"
import { forgetHealth } from "@/lib/whatsapp/health-service"
import type { ActionResult } from "@/actions/auth"

async function target(leadId: string) {
  const auth = await authoriseLead(leadId)
  if (!auth) return { error: "Lead not found or not assigned to you" } as const
  const phone = auth.lead.phone ? checkPhone(auth.lead.phone, countryForTimeZone(auth.organization.timezone)) : null
  if (!phone?.ok) return { error: "This lead has no usable phone number" } as const
  return { auth, e164: phone.e164 } as const
}

/** The customer told the team, by phone or in person, that they do not want WhatsApp messages. The person it is assigned to, or an owner or admin, can record it. */
export async function recordWhatsAppOptOut(leadId: string): Promise<ActionResult> {
  const found = await target(leadId)
  if ("error" in found) return { ok: false, message: found.error }
  const { auth, e164 } = found
  await prisma.whatsAppContact.upsert({
    where: { organizationId_phone: { organizationId: auth.organization.id, phone: e164 } },
    create: { organizationId: auth.organization.id, phone: e164, optOutAt: new Date(), optOutSource: "manual" },
    update: { optOutAt: new Date(), optOutSource: "manual" },
  })
  await logLeadEvent({ organizationId: auth.organization.id, leadId: auth.lead.id, type: "OPTED_OUT", actorId: auth.user.id, summary: "Team recorded that they do not want WhatsApp messages" })
  forgetHealth(auth.organization.id)
  revalidatePath(`/dashboard/calls/${auth.lead.id}`)
  return { ok: true }
}

/** Only an owner or admin, and only when the customer has asked to hear from you again. */
export async function restoreWhatsAppOptIn(leadId: string): Promise<ActionResult> {
  const found = await target(leadId)
  if ("error" in found) return { ok: false, message: found.error }
  const { auth, e164 } = found
  if (!auth.manager) return { ok: false, message: "Only an owner or admin can turn WhatsApp back on" }
  await prisma.whatsAppContact.updateMany({ where: { organizationId: auth.organization.id, phone: e164 }, data: { optOutAt: null, optOutSource: null } })
  await logLeadEvent({ organizationId: auth.organization.id, leadId: auth.lead.id, type: "OPTED_IN", actorId: auth.user.id, summary: "Team turned WhatsApp messages back on because the customer asked" })
  revalidatePath(`/dashboard/calls/${auth.lead.id}`)
  return { ok: true }
}
