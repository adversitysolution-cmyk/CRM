"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { loadLeadChat, type ChatPayload } from "@/lib/whatsapp/lead-chat"
import { authoriseLead, logOnTimeline, readyToSend } from "@/lib/whatsapp/lead-send"
import { sendWhatsAppMedia, sendWhatsAppTemplate, sendWhatsAppText } from "@/lib/whatsapp/service"
import { getStorage } from "@/lib/storage"
import { sniffFileType } from "@/lib/library-rules"
import { markReplied } from "@/lib/lead-reply"
import { buildSendComponents, renderBody, type TemplateContent } from "@/lib/whatsapp/templates"
import type { ActionResult } from "@/actions/auth"

export async function getLeadChat(leadId: string): Promise<ActionResult<ChatPayload>> {
  const auth = await authoriseLead(leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  const { e164: _e164, accountId: _accountId, ...payload } = await loadLeadChat({ organization: auth.organization, entitlements: auth.entitlements, lead: auth.lead })
  void _e164
  void _accountId
  return { ok: true, data: payload }
}

const textSchema = z.object({ leadId: z.string().min(1), text: z.string().trim().min(1, "Write a message first").max(4096) })

export async function sendLeadWhatsAppText(leadId: string, text: string): Promise<ActionResult> {
  const parsed = textSchema.safeParse({ leadId, text })
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Write a message first" }
  const ready = await readyToSend(parsed.data.leadId, "text")
  if ("error" in ready) return { ok: false, message: ready.error }
  const { auth, e164, accountId } = ready
  const result = await sendWhatsAppText({ organizationId: auth.organization.id, accountId, to: e164, text: parsed.data.text, leadId: auth.lead.id, sentById: auth.user.id })
  await logOnTimeline({ leadId: auth.lead.id, organizationId: auth.organization.id, userId: auth.user.id, body: parsed.data.text, ok: result.ok, error: result.ok ? undefined : result.message })
  if (result.ok) await markReplied({ organizationId: auth.organization.id, leadId: auth.lead.id, actorId: auth.user.id })
  revalidatePath(`/dashboard/calls/${auth.lead.id}`)
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}

const templateSchema = z.object({ leadId: z.string().min(1), templateId: z.string().min(1), values: z.record(z.string(), z.string().max(1024)) })

/** Starts or restarts a conversation with one of the company's approved templates, with its blanks filled in. */
export async function sendLeadWhatsAppTemplate(leadId: string, templateId: string, values: Record<string, string>): Promise<ActionResult> {
  const parsed = templateSchema.safeParse({ leadId, templateId, values })
  if (!parsed.success) return { ok: false, message: "Choose a template" }
  const ready = await readyToSend(parsed.data.leadId, "template")
  if ("error" in ready) return { ok: false, message: ready.error }
  const { auth, chat, e164, accountId } = ready
  const template = await prisma.whatsAppTemplate.findFirst({ where: { id: parsed.data.templateId, organizationId: auth.organization.id, account: { wabaId: chat.wabaId ?? "" }, status: "APPROVED" } })
  if (!template) return { ok: false, message: "That template is not available. It may have been paused or removed." }
  const picked = chat.templates.find((item) => item.id === template.id)
  if (picked?.needsPermission) return { ok: false, message: "This is a marketing template, and this person has not agreed to marketing messages on WhatsApp. Use a utility template, or wait for them to write first." }
  const content = template.content as unknown as TemplateContent
  if (content.unsupported) return { ok: false, message: `This template cannot be sent from LeadHub yet. ${content.unsupported}` }
  const numbers: Record<number, string> = {}
  for (const [key, value] of Object.entries(parsed.data.values)) numbers[Number(key)] = value
  const built = buildSendComponents(content, numbers)
  if (!built.ok) return { ok: false, message: built.message }
  const text = renderBody(content, numbers)
  const result = await sendWhatsAppTemplate({ organizationId: auth.organization.id, accountId, to: e164, name: template.name, language: template.language, components: built.components, leadId: auth.lead.id, sentById: auth.user.id, preview: text })
  await logOnTimeline({ leadId: auth.lead.id, organizationId: auth.organization.id, userId: auth.user.id, body: `Template “${template.name}”: ${text}`, ok: result.ok, error: result.ok ? undefined : result.message })
  if (result.ok) await markReplied({ organizationId: auth.organization.id, leadId: auth.lead.id, actorId: auth.user.id })
  revalidatePath(`/dashboard/calls/${auth.lead.id}`)
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}

const fileSchema = z.object({ leadId: z.string().min(1), fileId: z.string().min(1), caption: z.string().trim().max(1000).optional() })

/** Sends a file from the company's library (a price list, a brochure) in the chat. Like any free message it needs the customer to have written in the last 24 hours. */
export async function sendLeadWhatsAppFile(leadId: string, fileId: string, caption?: string): Promise<ActionResult> {
  const parsed = fileSchema.safeParse({ leadId, fileId, caption })
  if (!parsed.success) return { ok: false, message: "Choose a file to send" }
  const ready = await readyToSend(parsed.data.leadId, "text")
  if ("error" in ready) return { ok: false, message: ready.error }
  const { auth, e164, accountId } = ready
  const file = await prisma.libraryFile.findFirst({ where: { id: parsed.data.fileId, organizationId: auth.organization.id, archivedAt: null } })
  if (!file) return { ok: false, message: "That file is no longer in the library" }
  const bytes = await getStorage().get(file.key)
  const type = bytes ? sniffFileType(bytes) : null
  if (!bytes || !type) return { ok: false, message: "That file could not be read. Ask your admin to upload it again." }
  const result = await sendWhatsAppMedia({ organizationId: auth.organization.id, accountId, to: e164, leadId: auth.lead.id, sentById: auth.user.id, caption: parsed.data.caption, file: { bytes, mime: type.mime, fileName: file.fileName, type: type.whatsapp } })
  await logOnTimeline({ leadId: auth.lead.id, organizationId: auth.organization.id, userId: auth.user.id, body: `Sent the file “${file.title}”${parsed.data.caption ? `: ${parsed.data.caption}` : ""}`, ok: result.ok, error: result.ok ? undefined : result.message })
  if (result.ok) await markReplied({ organizationId: auth.organization.id, leadId: auth.lead.id, actorId: auth.user.id })
  revalidatePath(`/dashboard/calls/${auth.lead.id}`)
  return result.ok ? { ok: true } : { ok: false, message: result.message }
}
