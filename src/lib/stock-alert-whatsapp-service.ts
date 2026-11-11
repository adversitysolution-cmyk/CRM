import "server-only"
import { prisma } from "@/lib/db"
import { hasFeature } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { tokenFor } from "@/lib/whatsapp/account"
import { blanksLeft, parseAlertWhatsApp } from "@/lib/stock-alert-whatsapp"
import type { TemplateContent } from "@/lib/whatsapp/templates"
import type { WhatsAppAccount, WhatsAppTemplate } from "@prisma/client"
import { numberFor } from "@/lib/whatsapp/routing-service"

export type AlertKindKey = "restock" | "priceDrop"
export type AlertWhatsAppReady = { account: WhatsAppAccount; template: WhatsAppTemplate; content: TemplateContent; setup: { templateId: string; values?: Record<string, string> } }

/**
 * Whether stock alerts can go out on WhatsApp for this company right now: the plan includes WhatsApp, a number is connected,
 * and an approved template is chosen for this kind of alert with every blank filled. Anything less means email only, never an error.
 */
export async function alertWhatsAppReady(organizationId: string, kind: AlertKindKey): Promise<AlertWhatsAppReady | null> {
  const organization = await prisma.organization.findUnique({ where: { id: organizationId }, select: { plan: true, stockAlertWhatsApp: true, planVersion: { include: { plan: true } } } })
  if (!organization || !hasFeature(entitlementsOf(organization), "WHATSAPP")) return null
  const setup = parseAlertWhatsApp(organization.stockAlertWhatsApp)[kind]
  if (!setup) return null
  const account = await numberFor(organizationId, "SUPPORT")
  if (!account || account.status !== "CONNECTED" || !tokenFor(account)) return null
  const template = await prisma.whatsAppTemplate.findFirst({ where: { id: setup.templateId, organizationId, account: { wabaId: account.wabaId }, status: "APPROVED" } })
  if (!template) return null
  const content = template.content as unknown as TemplateContent
  if (content.unsupported || blanksLeft(content.variables ?? [], setup).length > 0) return null
  return { account, template, content, setup }
}
