import "server-only"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { limitOf } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { loadLeadChat } from "@/lib/whatsapp/lead-chat"
import { mayUseSeat } from "@/lib/whatsapp/eligibility"

/** The same rule as the rest of a lead's page: the person it is assigned to works it, and owners and admins can look. */
export async function authoriseLead(leadId: string) {
  const { organization, user, membership } = await requireOrg()
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId: organization.id }, include: { pipelineStage: true } })
  if (!lead) return null
  const manager = membership.role === "OWNER" || membership.role === "ADMIN"
  if (!manager && lead.assignedToId !== user.id) return null
  return { organization, user, lead, manager, entitlements: entitlementsOf(organization) }
}

/** Checks everything that must be true before a message goes out. Returns what to send with, or why not. */
export async function readyToSend(leadId: string, needs: "text" | "template") {
  const auth = await authoriseLead(leadId)
  if (!auth) return { error: "Lead not found or not assigned to you" } as const
  const chat = await loadLeadChat({ organization: auth.organization, entitlements: auth.entitlements, lead: auth.lead })
  if (chat.state.mode === "off") return { error: chat.state.reason ?? "WhatsApp is not available for this lead" } as const
  if (needs === "text" && chat.state.mode !== "text") return { error: chat.state.reason ?? "Start with an approved template" } as const
  if (!chat.e164 || !chat.accountId) return { error: "This lead has no usable WhatsApp number" } as const
  // The plan says how many people may use WhatsApp chat. Anyone who has already sent a message keeps their place.
  const senders = (await prisma.whatsAppMessage.findMany({ where: { organizationId: auth.organization.id, direction: "OUTBOUND", sentById: { not: null } }, distinct: ["sentById"], select: { sentById: true } })).map((row) => row.sentById as string)
  const limit = limitOf(auth.entitlements, "waAgents")
  if (!mayUseSeat(senders, auth.user.id, limit)) return { error: `Your plan allows ${limit} ${limit === 1 ? "person" : "people"} to use WhatsApp chat, and that is full. Ask your admin to raise the limit.` } as const
  return { auth, chat, e164: chat.e164, accountId: chat.accountId } as const
}

export async function logOnTimeline(input: { leadId: string; organizationId: string; userId: string; body: string; ok: boolean; error?: string }) {
  await prisma.leadMessage.create({ data: { leadId: input.leadId, organizationId: input.organizationId, sentById: input.userId, channel: "WHATSAPP", status: input.ok ? "SENT" : "FAILED", body: input.body, providerError: input.ok ? null : (input.error ?? null) } })
}
