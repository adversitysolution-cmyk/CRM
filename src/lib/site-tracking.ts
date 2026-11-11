import "server-only"
import { prisma } from "@/lib/db"
import { logLeadEvent } from "@/lib/lead-events"
import { notify } from "@/lib/notifications"
import { wakeLead } from "@/lib/dormant"
import { checkPhone, countryForTimeZone, phoneLookupForms } from "@/lib/phone"
import { cleanPage, describeVisit, matchProduct, SITE_NOTE_WINDOW_MS, sourceOf, TRACKING_RETENTION_DAYS, VIEW_REFRESH_MS } from "@/lib/site-tracking-rules"

type Org = { id: string; timezone: string }

async function visitorFor(organizationId: string, visitorKey: string, source: string) {
  return prisma.siteVisitor.upsert({
    where: { organizationId_visitorKey: { organizationId, visitorKey } },
    create: { organizationId, visitorKey, firstSource: source },
    update: { lastSeenAt: new Date() },
    select: { id: true, leadId: true },
  })
}

/** Ties this browser to a lead. The latest tie wins, since a phone or laptop can be handed to someone else. Earlier visits then count as theirs. */
async function linkVisitor(org: Org, visitorId: string, leadId: string, how: string) {
  const current = await prisma.siteVisitor.findUnique({ where: { id: visitorId }, select: { leadId: true } })
  if (current?.leadId === leadId) return
  await prisma.siteVisitor.update({ where: { id: visitorId }, data: { leadId } })
  const since = new Date(Date.now() - 30 * 86_400_000)
  const earlier = await prisma.sitePageView.count({ where: { visitorId, viewedAt: { gte: since } } })
  if (earlier > 0) await logLeadEvent({ organizationId: org.id, leadId, type: "SITE_VISIT", summary: `Recognised on your website (${how}): ${earlier} earlier page${earlier === 1 ? "" : "s"} viewed in the last 30 days` })
}

/** Someone opened the link we sent them and then went on to the website: that browser is that lead. */
async function identifyByLink(org: Org, visitorId: string, token: unknown) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(token)) return
  const link = await prisma.trackedLink.findFirst({ where: { token, organizationId: org.id }, select: { leadId: true } })
  if (link) await linkVisitor(org, visitorId, link.leadId, "from a link you sent")
}

/** A known lead is on the site. Marks them engaged, wakes them if inactive, and tells their owner, at most once in a while. */
async function engage(org: Org, leadId: string, labels: string[]) {
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId: org.id }, select: { id: true, name: true, assignedToId: true } })
  if (!lead) return
  const now = new Date()
  await prisma.lead.update({ where: { id: lead.id }, data: { lastEngagedAt: now } })
  await wakeLead({ organizationId: org.id, leadId: lead.id, reason: "visited_site" })
  const recent = await prisma.leadEvent.findFirst({ where: { leadId: lead.id, type: "SITE_VISIT", summary: { startsWith: "Visited" }, createdAt: { gt: new Date(now.getTime() - SITE_NOTE_WINDOW_MS) } }, select: { id: true } })
  if (recent) return
  const what = describeVisit(labels)
  await logLeadEvent({ organizationId: org.id, leadId: lead.id, type: "SITE_VISIT", summary: what })
  const recipients = lead.assignedToId
    ? [lead.assignedToId]
    : (await prisma.membership.findMany({ where: { organizationId: org.id, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })).map((row) => row.userId)
  const bucket = Math.floor(now.getTime() / SITE_NOTE_WINDOW_MS)
  await Promise.all(recipients.map((recipientId) => notify({
    recipientId,
    organizationId: org.id,
    type: "LINK_VIEWED",
    priority: "IMPORTANT",
    title: `${lead.name ?? "A lead"} is on your website`,
    body: `${what.replace("Visited your website", "They are looking at your site")}. A good moment to follow up.`,
    href: `/dashboard/calls/${lead.id}`,
    dedupeKey: `site-visit:${lead.id}:${recipientId}:${bucket}`,
  })))
}

export type ViewInput = { visitorKey: string; url: unknown; title?: unknown; referrer?: unknown; utmSource?: unknown; linkToken?: unknown }

/**
 * One page viewed on the company's website. Keeps only the host, path and page title. Never throws: a visitor's page must not suffer for our bookkeeping.
 * Returns whether the view was kept.
 */
export async function recordPageView(org: Org, input: ViewInput): Promise<boolean> {
  try {
    const page = cleanPage(input.url)
    if (!page) return false
    const visitor = await visitorFor(org.id, input.visitorKey, sourceOf({ utmSource: input.utmSource, referrer: input.referrer, ownHost: page.host }))
    await identifyByLink(org, visitor.id, input.linkToken)
    const latest = await prisma.sitePageView.findFirst({ where: { visitorId: visitor.id, host: page.host, path: page.path }, orderBy: { viewedAt: "desc" }, select: { viewedAt: true } })
    if (latest && Date.now() - latest.viewedAt.getTime() < VIEW_REFRESH_MS) return false
    const products = await prisma.product.findMany({ where: { organizationId: org.id, deletedAt: null, productUrl: { not: null } }, select: { id: true, name: true, productUrl: true }, take: 1000 })
    const productId = matchProduct(products, page)
    const title = typeof input.title === "string" ? input.title.replace(/\s+/g, " ").trim().slice(0, 150) || null : null
    await prisma.sitePageView.create({ data: { organizationId: org.id, visitorId: visitor.id, host: page.host, path: page.path, title, productId } })
    const leadId = (await prisma.siteVisitor.findUnique({ where: { id: visitor.id }, select: { leadId: true } }))?.leadId
    if (leadId) {
      const label = products.find((product) => product.id === productId)?.name ?? title ?? page.path
      await engage(org, leadId, [label])
    }
    return true
  } catch (error) {
    console.error(JSON.stringify({ event: "site_view_failed", error: error instanceof Error ? error.message : "unknown" }))
    return false
  }
}

/**
 * The website says who this browser is (the visitor just gave an email or phone on a form of their own). Links them only to a lead that
 * already exists and matches exactly one lead; nothing is created, and the caller learns nothing about whether anyone matched.
 */
export async function identifyByContact(org: Org, visitorKey: string, contact: { email?: unknown; phone?: unknown }): Promise<void> {
  try {
    const email = typeof contact.email === "string" ? contact.email.trim().toLowerCase().slice(0, 254) : ""
    const phoneCheck = typeof contact.phone === "string" && contact.phone.trim() ? checkPhone(contact.phone.trim().slice(0, 30), countryForTimeZone(org.timezone)) : null
    const or = [
      ...(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? [{ email: { equals: email, mode: "insensitive" as const } }] : []),
      ...(phoneCheck?.ok ? [{ phone: { in: phoneLookupForms(phoneCheck.e164) } }] : []),
    ]
    if (!or.length) return
    const leads = await prisma.lead.findMany({ where: { organizationId: org.id, OR: or }, select: { id: true }, take: 2 })
    if (leads.length !== 1) return
    const visitor = await visitorFor(org.id, visitorKey, "direct")
    await linkVisitor(org, visitor.id, leads[0].id, "by email or phone")
  } catch (error) {
    console.error(JSON.stringify({ event: "site_identify_failed", error: error instanceof Error ? error.message : "unknown" }))
  }
}

/** Page views are kept for a limited time; visitors nobody has seen for as long are removed too. */
export async function purgeOldVisits(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - TRACKING_RETENTION_DAYS * 86_400_000)
  const views = await prisma.sitePageView.deleteMany({ where: { viewedAt: { lt: cutoff } } })
  await prisma.siteVisitor.deleteMany({ where: { lastSeenAt: { lt: cutoff }, leadId: null } })
  return views.count
}
