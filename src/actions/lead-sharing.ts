"use server"

import { z } from "zod"
import { prisma } from "@/lib/db"
import { authoriseLead } from "@/lib/whatsapp/lead-send"
import { renderReply } from "@/lib/quick-replies"
import { ensureLink, linkUrl } from "@/lib/tracked-links"
import { formatBytes } from "@/lib/library-rules"
import type { ActionResult } from "@/actions/auth"

export type ShareOptions = {
  replies: { id: string; title: string; text: string }[]
  files: { id: string; title: string; description: string; size: string; isImage: boolean }[]
  products: { id: string; name: string; versions: number }[]
}

/** What a person can drop into a message to this lead: the saved replies (already worded for this lead), the files, the products. */
export async function getShareOptions(leadId: string): Promise<ActionResult<ShareOptions>> {
  const auth = await authoriseLead(leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  const orgId = auth.organization.id
  const [replies, files, products] = await Promise.all([
    prisma.quickReply.findMany({ where: { organizationId: orgId, active: true }, orderBy: [{ uses: "desc" }, { title: "asc" }], take: 100 }),
    prisma.libraryFile.findMany({ where: { organizationId: orgId, archivedAt: null }, orderBy: { title: "asc" }, take: 100 }),
    prisma.product.findMany({ where: { organizationId: orgId, deletedAt: null, status: "ACTIVE" }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true, _count: { select: { variants: { where: { archivedAt: null } } } } } }),
  ])
  const values = { name: auth.lead.name, company: auth.organization.name, agent: auth.user.name }
  return {
    ok: true,
    data: {
      replies: replies.map((reply) => ({ id: reply.id, title: reply.title, text: renderReply(reply.body, values) })),
      files: files.map((file) => ({ id: file.id, title: file.title, description: file.description, size: formatBytes(file.byteSize), isImage: file.mimeType.startsWith("image/") })),
      products: products.map((product) => ({ id: product.id, name: product.name, versions: product._count.variants })),
    },
  }
}

const shareSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("PRODUCT"), leadId: z.string().min(1), id: z.string().min(1) }),
  z.object({ kind: z.literal("FILE"), leadId: z.string().min(1), id: z.string().min(1) }),
])

/** A link made for this lead alone, so we can tell when they open it. Returns the address and a name for it. */
export async function createShareLink(input: z.input<typeof shareSchema>): Promise<ActionResult<{ url: string; label: string }>> {
  const parsed = shareSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Choose what to share" }
  const auth = await authoriseLead(parsed.data.leadId)
  if (!auth) return { ok: false, message: "Lead not found or not assigned to you" }
  const base = { organizationId: auth.organization.id, leadId: auth.lead.id, createdById: auth.user.id }
  if (parsed.data.kind === "PRODUCT") {
    const product = await prisma.product.findFirst({ where: { id: parsed.data.id, organizationId: auth.organization.id, deletedAt: null, status: "ACTIVE" }, select: { id: true, name: true } })
    if (!product) return { ok: false, message: "That product is not available" }
    const link = await ensureLink({ ...base, kind: "PRODUCT", productId: product.id })
    return { ok: true, data: { url: linkUrl("PRODUCT", link.token), label: product.name } }
  }
  const file = await prisma.libraryFile.findFirst({ where: { id: parsed.data.id, organizationId: auth.organization.id, archivedAt: null }, select: { id: true, title: true } })
  if (!file) return { ok: false, message: "That file is no longer in the library" }
  const link = await ensureLink({ ...base, kind: "FILE", fileId: file.id })
  return { ok: true, data: { url: linkUrl("FILE", link.token), label: file.title } }
}

/** Counts a saved reply as used, so the owner can see which ones earn their place. Best effort. */
export async function recordReplyUse(leadId: string, replyId: string): Promise<ActionResult> {
  const auth = await authoriseLead(leadId)
  if (!auth) return { ok: false }
  await prisma.quickReply.updateMany({ where: { id: replyId, organizationId: auth.organization.id }, data: { uses: { increment: 1 } } })
  return { ok: true }
}

/**
 * Turns a sent product, price-list or receipt link off, so it stops working at once. The customer's own assignee, or an owner or admin,
 * can do this. Links are never deleted, so the history on the lead stays intact.
 */
export async function revokeShareLink(linkId: string): Promise<ActionResult> {
  const link = await prisma.trackedLink.findFirst({ where: { id: linkId }, select: { id: true, leadId: true, revokedAt: true } })
  if (!link) return { ok: false, message: "Link not found" }
  const auth = await authoriseLead(link.leadId)
  if (!auth) return { ok: false, message: "Link not found" }
  if (link.revokedAt) return { ok: true }
  await prisma.trackedLink.updateMany({ where: { id: link.id, organizationId: auth.organization.id, revokedAt: null }, data: { revokedAt: new Date() } })
  return { ok: true }
}
