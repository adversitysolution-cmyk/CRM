import "server-only"
import { prisma } from "@/lib/db"
import { checkPhone, countryForTimeZone } from "@/lib/phone"
import { hasFeature, type Entitlements } from "@/lib/entitlements"
import { chatState } from "@/lib/whatsapp/eligibility"
import { defaultValue, firstNameOf, type TemplateContent } from "@/lib/whatsapp/templates"
import { numberFor } from "@/lib/whatsapp/routing-service"

export type ThreadMessage = {
  id: string
  direction: "IN" | "OUT"
  kind: string
  body: string | null
  templateName: string | null
  status: "QUEUED" | "SENT" | "DELIVERED" | "READ" | "FAILED" | "RECEIVED"
  error: string | null
  at: string
  by: string | null
}

export type ChatTemplate = {
  id: string
  name: string
  language: string
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION"
  header: string | null
  body: string
  footer: string | null
  variables: { index: number; label: string; example: string; value: string }[]
  /** Marketing messages may only go to people who agreed to them, or who wrote to us first. */
  needsPermission: boolean
}

export type ChatPayload = {
  state: { mode: "off" | "template" | "text"; reason: string | null; windowEndsAt: string | null }
  thread: ThreadMessage[]
  /** Approved templates that can start or restart the conversation. */
  templates: ChatTemplate[]
  /** Approved templates left out because LeadHub cannot send them yet. */
  hiddenTemplates: number
  numberLabel: string | null
}

/** A lead's phone as +country number, or null when it cannot be read as one. */
export function leadPhoneE164(phone: string | null, timezone: string): string | null {
  if (!phone) return null
  const checked = checkPhone(phone, countryForTimeZone(timezone))
  if (checked.ok) return checked.e164
  return null
}

/** Whether the company asks for a call before WhatsApp, and whether a call has reached this lead. Calls that got no answer do not count. */
async function callRuleFor(organizationId: string, leadId: string): Promise<{ required: boolean; spokeToThem: boolean }> {
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { callBeforeWhatsApp: true } })
  if (!org?.callBeforeWhatsApp) return { required: false, spokeToThem: true }
  const spoke = await prisma.callLog.count({ where: { organizationId, leadId, outcome: { in: ["CONNECTED", "CALLBACK_REQUESTED", "CONVERTED"] } } })
  return { required: true, spokeToThem: spoke > 0 }
}

/** Everything the chat on a lead's page needs: whether messaging is allowed (and why not), and the conversation so far. */
export async function loadLeadChat({
  organization,
  entitlements,
  lead,
}: {
  organization: { id: string; timezone: string; name: string }
  entitlements: Entitlements
  lead: { id: string; name: string | null; phone: string | null; assignedToId?: string | null; pipelineStage: { allowWhatsApp: boolean } | null }
}): Promise<ChatPayload & { e164: string | null; accountId: string | null; wabaId: string | null }> {
  const e164 = leadPhoneE164(lead.phone, organization.timezone)
  const [account, contact, rows, approved, callRule] = await Promise.all([
    // The number the team chats from: the one this person last wrote to, else the number of whoever owns the lead, else the shared support number.
    numberFor(organization.id, "SUPPORT", { phone: e164, userId: lead.assignedToId }).then((routed) => routed ?? prisma.whatsAppAccount.findFirst({ where: { organizationId: organization.id }, orderBy: { connectedAt: "asc" } })),
    e164 ? prisma.whatsAppContact.findUnique({ where: { organizationId_phone: { organizationId: organization.id, phone: e164 } } }) : null,
    prisma.whatsAppMessage.findMany({
      where: { organizationId: organization.id, OR: [{ leadId: lead.id }, ...(e164 ? [{ contactPhone: e164 }] : [])] },
      orderBy: { createdAt: "desc" },
      take: 150,
      include: { sentBy: { select: { name: true } } },
    }),
    prisma.whatsAppTemplate.findMany({ where: { organizationId: organization.id, status: "APPROVED" }, include: { account: { select: { wabaId: true } } }, orderBy: [{ name: "asc" }, { language: "asc" }] }),
    callRuleFor(organization.id, lead.id),
  ])
  const state = chatState({
    callRule,
    planHasWhatsApp: hasFeature(entitlements, "WHATSAPP"),
    stageAllowsWhatsApp: lead.pipelineStage ? lead.pipelineStage.allowWhatsApp : true,
    hasAccount: Boolean(account),
    accountStatus: account?.status ?? null,
    hasPhone: Boolean(e164),
    contact,
  })
  return {
    e164,
    accountId: account?.id ?? null,
    wabaId: account?.wabaId ?? null,
    state: { mode: state.mode, reason: state.reason, windowEndsAt: state.windowEndsAt ? state.windowEndsAt.toISOString() : null },
    hiddenTemplates: approved.filter((row) => row.account.wabaId === account?.wabaId && Boolean((row.content as unknown as TemplateContent).unsupported)).length,
    templates: approved.filter((row) => row.account.wabaId === account?.wabaId && !(row.content as unknown as TemplateContent).unsupported).map((row) => {
      const content = row.content as unknown as TemplateContent
      return {
        id: row.id,
        name: row.name,
        language: row.language,
        category: row.category,
        header: content.header ?? null,
        body: content.body ?? "",
        footer: content.footer ?? null,
        variables: (content.variables ?? []).map((variable) => ({ index: variable.index, label: variable.label, example: variable.example, value: defaultValue(variable, { firstName: firstNameOf(lead.name), company: organization.name }) })),
        needsPermission: row.category === "MARKETING" && !contact?.optInAt && !contact?.lastInboundAt,
      }
    }),
    numberLabel: account ? account.displayPhone : null,
    thread: rows.reverse().map((row) => ({
      id: row.id,
      direction: row.direction === "INBOUND" ? "IN" : "OUT",
      kind: row.kind,
      body: row.body,
      templateName: row.templateName,
      status: row.status,
      error: row.errorMessage,
      at: row.createdAt.toISOString(),
      by: row.sentBy?.name ?? null,
    })),
  }
}
