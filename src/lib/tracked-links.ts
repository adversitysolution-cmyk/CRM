import "server-only"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { notify } from "@/lib/notifications"
import { logLeadEvent } from "@/lib/lead-events"
import { wakeLead } from "@/lib/dormant"
import { isLikelyBot, newLinkToken, REFRESH_WINDOW_MS, timesPhrase } from "@/lib/link-rules"

const REUSE_DAYS = 60

export function linkUrl(kind: "PRODUCT" | "FILE" | "RECEIPT", token: string): string {
  return `${env.APP_URL.replace(/\/$/, "")}/${kind === "PRODUCT" ? "p" : kind === "RECEIPT" ? "r" : "d"}/${token}`
}

/**
 * The link to send a lead for a product or a file. Sending the same thing to the same person again reuses the link,
 * so their opens add up on one line instead of scattering across several.
 */
export async function ensureLink(input: { organizationId: string; leadId: string; createdById: string } & ({ kind: "PRODUCT"; productId: string } | { kind: "FILE"; fileId: string })) {
  const target = input.kind === "PRODUCT" ? { productId: input.productId } : { fileId: input.fileId }
  const existing = await prisma.trackedLink.findFirst({
    where: { organizationId: input.organizationId, leadId: input.leadId, kind: input.kind, ...target, createdAt: { gt: new Date(Date.now() - REUSE_DAYS * 86_400_000) } },
    orderBy: { createdAt: "desc" },
  })
  if (existing) return existing
  return prisma.trackedLink.create({ data: { token: newLinkToken(), organizationId: input.organizationId, leadId: input.leadId, kind: input.kind, createdById: input.createdById, ...target } })
}

/**
 * Someone opened a link. Records it, marks the lead as showing interest and tells its owner, unless it was a link preview
 * or a page refresh. Always safe to call: it never throws, since a customer must still get their page if our bookkeeping fails.
 */
export async function recordView(token: string, userAgent: string | null): Promise<void> {
  try {
    if (isLikelyBot(userAgent)) return
    const link = await prisma.trackedLink.findUnique({
      where: { token },
      include: { lead: { select: { id: true, name: true, assignedToId: true } }, product: { select: { name: true } }, file: { select: { title: true } }, sale: { select: { productName: true } } },
    })
    if (!link) return
    const now = new Date()
    if (link.lastClickedAt && now.getTime() - link.lastClickedAt.getTime() < REFRESH_WINDOW_MS) return
    const updated = await prisma.trackedLink.update({ where: { id: link.id }, data: { clickCount: { increment: 1 }, lastClickedAt: now } })
    if (!link.firstClickedAt) await prisma.trackedLink.updateMany({ where: { id: link.id, firstClickedAt: null }, data: { firstClickedAt: now } })
    await prisma.lead.update({ where: { id: link.leadId }, data: { lastEngagedAt: now } })
    await wakeLead({ organizationId: link.organizationId, leadId: link.leadId, reason: "opened_link" })
    const what = link.product?.name ?? link.file?.title ?? link.sale?.productName ?? "a link"
    const who = link.lead.name ?? "The customer"
    await logLeadEvent({ organizationId: link.organizationId, leadId: link.leadId, type: "LINK_VIEWED", summary: `${who} opened ${link.kind === "FILE" ? "the file" : link.kind === "RECEIPT" ? "the receipt for" : "the page for"} “${what}” ${timesPhrase(updated.clickCount)}` })
    const recipients = link.lead.assignedToId
      ? [link.lead.assignedToId]
      : (await prisma.membership.findMany({ where: { organizationId: link.organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })).map((row) => row.userId)
    const hour = Math.floor(now.getTime() / 3_600_000)
    await Promise.all(recipients.map((recipientId) => notify({
      recipientId,
      organizationId: link.organizationId,
      type: "LINK_VIEWED",
      priority: "IMPORTANT",
      title: `${who} is looking at ${what}`,
      body: updated.clickCount > 1 ? `Opened ${updated.clickCount} times. A good moment to follow up.` : "They opened the link you sent. A good moment to follow up.",
      href: `/dashboard/calls/${link.leadId}`,
      dedupeKey: `link-view:${link.id}:${recipientId}:${hour}`,
    })))
  } catch (error) {
    console.error("link_view_failed", error)
  }
}
