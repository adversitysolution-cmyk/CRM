import { marketingPaused } from "@/lib/whatsapp/health-service"
import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { checkPhone, countryForTimeZone } from "@/lib/phone"
import { resolveDateRange } from "@/lib/timezone"
import { limitOf, type Entitlements } from "@/lib/entitlements"
import { tokenFor } from "@/lib/whatsapp/account"
import { sendWhatsAppTemplate } from "@/lib/whatsapp/service"
import { notify } from "@/lib/notifications"
import {
  REPEAT_DAYS,
  daysNeeded,
  portfolioTier,
  checkLaunch,
  estimateCost,
  monthStart,
  roomToday,
  tally,
  tierCap,
  whyLeftOut,
  type LaunchCheck,
  type SkipReason,
  type WhatsAppAudience,
} from "@/lib/whatsapp/campaign-rules"
import { buildSendComponents, firstNameOf, renderBody, type TemplateCategory, type TemplateContent } from "@/lib/whatsapp/templates"

const LEAD_SCAN_LIMIT = 30_000
const BATCH = 100
const PARALLEL = 5
const STALE_CLAIM_MS = 5 * 60_000
const MAX_ATTEMPTS = 3

type Org = { id: string; name: string; timezone: string }
export type Planned = { leadId: string | null; phone: string; name: string | null; skip: SkipReason | null }

function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/** Everyone the audience selects who has a phone number, each marked with the reason they must be left out, or null if they will get it. */
export async function planAudience({ organization, audience, category }: { organization: Org; audience: WhatsAppAudience; category: TemplateCategory }): Promise<Planned[]> {
  const where: Prisma.LeadWhereInput = { organizationId: organization.id, phone: { not: null } }
  if (audience.mode === "FILTERED") {
    if (audience.sourceIds.length) where.sourceId = { in: audience.sourceIds }
    const stageTerms: Prisma.LeadWhereInput[] = []
    if (audience.stageIds.length) stageTerms.push({ stageId: { in: audience.stageIds } })
    if (audience.includeNoPipeline) stageTerms.push({ stageId: null })
    if (stageTerms.length) where.OR = stageTerms
    const range = resolveDateRange(audience.from, audience.to, organization.timezone)
    if (range.gte || range.lt) where.receivedAt = { ...(range.gte ? { gte: range.gte } : {}), ...(range.lt ? { lt: range.lt } : {}) }
  }
  const leads = await prisma.lead.findMany({ where, orderBy: [{ receivedAt: "desc" }, { id: "desc" }], take: LEAD_SCAN_LIMIT, select: { id: true, name: true, phone: true } })
  const country = countryForTimeZone(organization.timezone)
  const seen = new Set<string>()
  const rows: Planned[] = []
  for (const lead of leads) {
    const checked = checkPhone(lead.phone ?? "", country)
    if (!checked.ok) { rows.push({ leadId: lead.id, phone: lead.phone ?? "", name: lead.name, skip: "BAD_NUMBER" }); continue }
    if (seen.has(checked.e164)) { rows.push({ leadId: lead.id, phone: checked.e164, name: lead.name, skip: "DUPLICATE" }); continue }
    seen.add(checked.e164)
    rows.push({ leadId: lead.id, phone: checked.e164, name: lead.name, skip: null })
  }
  const phones = rows.filter((row) => row.skip === null).map((row) => row.phone)
  const contacts = new Map<string, Awaited<ReturnType<typeof prisma.whatsAppContact.findMany>>[number]>()
  const recent = new Set<string>()
  const since = new Date(Date.now() - REPEAT_DAYS * 86_400_000)
  for (const part of chunks(phones, 5000)) {
    const [found, sent] = await Promise.all([
      prisma.whatsAppContact.findMany({ where: { organizationId: organization.id, phone: { in: part } } }),
      prisma.whatsAppCampaignRecipient.findMany({ where: { phone: { in: part }, status: "SENT", sentAt: { gte: since }, campaign: { organizationId: organization.id } }, select: { phone: true }, distinct: ["phone"] }),
    ])
    for (const contact of found) contacts.set(contact.phone, contact)
    for (const row of sent) recent.add(row.phone)
  }
  for (const row of rows) {
    if (row.skip !== null) continue
    row.skip = whyLeftOut(category, contacts.get(row.phone) ?? null, recent.has(row.phone))
  }
  // "At most N people": keep the first N who will receive it (newest leads first); the rest are simply not part of this campaign.
  if (audience.limit) {
    let kept = 0
    return rows.filter((row) => (row.skip !== null ? true : ++kept <= audience.limit!))
  }
  return rows
}

export type Preview = {
  counts: ReturnType<typeof tally>
  rate: { price: number; currency: string } | null
  estimatedCost: number | null
  check: LaunchCheck
  today: { cap: number; used: number; room: number; days: number }
  sample: string[]
}

async function rateFor(category: TemplateCategory) {
  const row = await prisma.whatsAppRate.findUnique({ where: { country_category: { country: "IN", category } } })
  return row ? { price: Number(row.price), currency: row.currency } : null
}

/** How many campaigns have been started, and how many marketing messages have gone out, this calendar month. */
export async function monthlyUsage(organization: Org) {
  const start = monthStart(organization.timezone)
  const [campaigns, marketing] = await Promise.all([
    prisma.whatsAppCampaign.count({ where: { organizationId: organization.id, startedAt: { gte: start } } }),
    prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "WhatsAppMessage" m
      JOIN "WhatsAppTemplate" t ON t."accountId" = m."accountId" AND t."name" = m."templateName" AND t."language" = m."templateLanguage"
      WHERE m."organizationId" = ${organization.id} AND m."direction" = 'OUTBOUND' AND m."kind" = 'TEMPLATE' AND t."category" = 'MARKETING' AND m."createdAt" >= ${start}`,
  ])
  return { campaigns, marketing: marketing[0]?.n ?? 0 }
}

/** People messaged with a template in the last 24 hours from any of the company's numbers, since Meta's limit is shared by all of them. */
async function messagedLast24h(organizationId: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ n: number }[]>`SELECT count(DISTINCT "contactPhone")::int AS n FROM "WhatsAppMessage" WHERE "organizationId" = ${organizationId} AND "direction" = 'OUTBOUND' AND "kind" = 'TEMPLATE' AND "createdAt" >= now() - interval '24 hours'`
  return rows[0]?.n ?? 0
}

/** The daily-limit tier the company shares: the highest any of its numbers reports. */
async function companyTier(organizationId: string, own: string | null): Promise<string | null> {
  const rows = await prisma.whatsAppAccount.findMany({ where: { organizationId, status: { not: "DISCONNECTED" } }, select: { messagingTier: true } })
  return portfolioTier([own, ...rows.map((row) => row.messagingTier)])
}

/** What a campaign would do right now, without doing it: who gets it, who is left out and why, the estimated cost, and whether the plan allows it. */
export async function previewCampaign({ organization, entitlements, account, category, audience, planned: given }: { organization: Org; entitlements: Entitlements; account: { id: string; messagingTier: string | null }; category: TemplateCategory; audience: WhatsAppAudience; planned?: Planned[] }): Promise<Preview> {
  const planned = given ?? (await planAudience({ organization, audience, category }))
  const counts = tally(planned.map((row) => row.skip))
  const [rate, usage, used, tier] = await Promise.all([rateFor(category), monthlyUsage(organization), messagedLast24h(organization.id), companyTier(organization.id, account.messagingTier)])
  return {
    counts,
    rate,
    estimatedCost: estimateCost(counts.willSend, rate),
    check: checkLaunch({ willSend: counts.willSend, category, campaignsThisMonth: usage.campaigns, marketingThisMonth: usage.marketing, limits: { campaignsPerMonth: limitOf(entitlements, "waCampaignsPerMonth"), marketingPerMonth: limitOf(entitlements, "waMarketingPerMonth") } }),
    today: { cap: tierCap(tier), used, room: roomToday(tier, used), days: daysNeeded(counts.willSend, tierCap(tier), roomToday(tier, used)) },
    sample: planned.filter((row) => row.skip === null && row.name).slice(0, 5).map((row) => row.name as string),
  }
}

/**
 * Starts a campaign. The group of people is fixed here, so a later change to the Leads list cannot add anyone mid-send.
 * Everyone who must be left out is kept on the list with the reason, so the report can explain every number.
 */
export async function startCampaign({
  organization,
  entitlements,
  userId,
  account,
  template,
  name,
  audience,
  values,
  scheduledAt,
}: {
  organization: Org
  entitlements: Entitlements
  userId: string
  account: { id: string; messagingTier: string | null }
  template: { id: string; name: string; language: string; category: TemplateCategory; content: TemplateContent }
  name: string
  audience: WhatsAppAudience
  values: Record<string, string>
  scheduledAt: Date | null
}): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  if (template.category === "MARKETING" && (await marketingPaused(organization.id, account.id))) return { ok: false, message: "Your WhatsApp number is being protected right now, so offers are on hold. See Number health in WhatsApp settings." }
  const planned = await planAudience({ organization, audience, category: template.category })
  const preview = await previewCampaign({ organization, entitlements, account, category: template.category, audience, planned })
  if (!preview.check.ok) return { ok: false, message: preview.check.problems[0] }
  const willSend = planned.filter((row) => row.skip === null)
  const now = new Date()
  const status = scheduledAt && scheduledAt > now ? "SCHEDULED" : "SENDING"
  const campaign = await prisma.whatsAppCampaign.create({
    data: {
      organizationId: organization.id,
      accountId: account.id,
      templateId: template.id,
      templateSnapshot: { name: template.name, language: template.language, category: template.category, content: template.content } as unknown as Prisma.InputJsonObject,
      name,
      status,
      audience: audience as unknown as Prisma.InputJsonObject,
      values,
      scheduledAt: status === "SCHEDULED" ? scheduledAt : null,
      startedAt: status === "SENDING" ? now : null,
      totalRecipients: willSend.length,
      skippedCount: planned.length - willSend.length,
      estimatedCost: preview.estimatedCost,
      createdById: userId,
    },
  })
  for (const part of chunks(planned, 2000)) {
    await prisma.whatsAppCampaignRecipient.createMany({
      data: part.map((row) => ({ campaignId: campaign.id, leadId: row.leadId, phone: row.phone, name: row.name, status: row.skip ? ("SKIPPED" as const) : ("PENDING" as const), reason: row.skip })),
      skipDuplicates: true,
    })
  }
  return { ok: true, id: campaign.id }
}

export async function changeCampaign(organizationId: string, id: string, action: "PAUSE" | "RESUME" | "CANCEL"): Promise<{ ok: boolean; message?: string }> {
  const campaign = await prisma.whatsAppCampaign.findFirst({ where: { id, organizationId } })
  if (!campaign) return { ok: false, message: "Campaign not found" }
  if (action === "PAUSE") {
    if (campaign.status !== "SENDING" && campaign.status !== "SCHEDULED") return { ok: false, message: "Only a running or scheduled campaign can be paused" }
    await prisma.whatsAppCampaign.update({ where: { id }, data: { status: "PAUSED" } })
  } else if (action === "RESUME") {
    if (campaign.status !== "PAUSED") return { ok: false, message: "This campaign is not paused" }
    const future = campaign.scheduledAt && campaign.scheduledAt > new Date() && !campaign.startedAt
    await prisma.whatsAppCampaign.update({ where: { id }, data: { status: future ? "SCHEDULED" : "SENDING", startedAt: campaign.startedAt ?? (future ? null : new Date()) } })
  } else {
    if (campaign.status === "COMPLETED" || campaign.status === "CANCELLED") return { ok: false, message: "This campaign has already finished" }
    await prisma.$transaction([
      prisma.whatsAppCampaign.update({ where: { id }, data: { status: "CANCELLED", completedAt: new Date() } }),
      prisma.whatsAppCampaignRecipient.updateMany({ where: { campaignId: id, status: { in: ["PENDING", "SENDING"] } }, data: { status: "SKIPPED", reason: "CANCELLED" } }),
    ])
  }
  return { ok: true }
}

type Claimed = { id: string; leadId: string | null; phone: string; name: string | null; attempts: number }

async function claim(campaignId: string, limit: number): Promise<Claimed[]> {
  // Anything claimed long ago and never finished was lost with a crashed run. Put it back unless it did go out.
  await prisma.whatsAppCampaignRecipient.updateMany({ where: { campaignId, status: "SENDING", messageId: { not: null } }, data: { status: "SENT", sentAt: new Date() } })
  await prisma.whatsAppCampaignRecipient.updateMany({ where: { campaignId, status: "SENDING", messageId: null, claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) } }, data: { status: "PENDING", claimedAt: null } })
  return prisma.$queryRaw<Claimed[]>`
    UPDATE "WhatsAppCampaignRecipient" SET "status" = 'SENDING', "claimedAt" = now(), "attempts" = "attempts" + 1
    WHERE "id" IN (SELECT "id" FROM "WhatsAppCampaignRecipient" WHERE "campaignId" = ${campaignId} AND "status" = 'PENDING' ORDER BY "createdAt", "id" LIMIT ${limit} FOR UPDATE SKIP LOCKED)
    RETURNING "id", "leadId", "phone", "name", "attempts"`
}

export type DispatchResult = { campaignId: string; sent: number; failed: number; skipped: number; done: boolean }

/** One pass over every campaign that is due or running. Called every half minute by the same worker that sends email campaigns. */
export async function dispatchWhatsAppCampaigns(now: Date = new Date()): Promise<DispatchResult[]> {
  await prisma.whatsAppCampaign.updateMany({ where: { status: "SCHEDULED", scheduledAt: { lte: now } }, data: { status: "SENDING", startedAt: now } })
  const running = await prisma.whatsAppCampaign.findMany({ where: { status: "SENDING" }, include: { account: true, organization: { select: { id: true, name: true, timezone: true } } }, orderBy: { startedAt: "asc" }, take: 20 })
  const results: DispatchResult[] = []
  for (const campaign of running) {
    results.push(await runCampaign(campaign))
  }
  return results
}

async function runCampaign(campaign: Awaited<ReturnType<typeof prisma.whatsAppCampaign.findMany<{ include: { account: true; organization: { select: { id: true; name: true; timezone: true } } } }>>>[number]): Promise<DispatchResult> {
  const result: DispatchResult = { campaignId: campaign.id, sent: 0, failed: 0, skipped: 0, done: false }
  const snapshot = campaign.templateSnapshot as unknown as { name: string; language: string; category: TemplateCategory; content: TemplateContent }
  if (campaign.account.status !== "CONNECTED" || !tokenFor(campaign.account)) return result
  // A running offer campaign waits while the number is being protected, and carries on when it recovers.
  if (snapshot.category === "MARKETING" && (await marketingPaused(campaign.organizationId, campaign.accountId))) return result

  const room = roomToday(await companyTier(campaign.organizationId, campaign.account.messagingTier), await messagedLast24h(campaign.organizationId))
  const rows = room > 0 ? await claim(campaign.id, Math.min(BATCH, room)) : []
  const fixed = (campaign.values ?? {}) as Record<string, string>

  // Someone may have been blocked, opted out or found to be off WhatsApp since the campaign began. Check again just before sending.
  const contacts = new Map((await prisma.whatsAppContact.findMany({ where: { organizationId: campaign.organizationId, phone: { in: rows.map((row) => row.phone) } } })).map((contact) => [contact.phone, contact]))

  const work = async (row: Claimed) => {
    const contact = contacts.get(row.phone)
    const reason = contact?.blockedAt ? "BLOCKED" : contact?.optOutAt ? "OPTED_OUT" : contact?.notOnWhatsAppAt ? "NOT_ON_WHATSAPP" : null
    if (reason) {
      await prisma.whatsAppCampaignRecipient.update({ where: { id: row.id }, data: { status: "SKIPPED", reason } })
      result.skipped++
      return
    }
    const values: Record<number, string> = {}
    for (const variable of snapshot.content.variables) {
      values[variable.index] = variable.source === "FIRST_NAME" ? (firstNameOf(row.name) ?? "there") : variable.source === "COMPANY" ? campaign.organization.name : (fixed[String(variable.index)] ?? "")
    }
    const built = buildSendComponents(snapshot.content, values)
    if (!built.ok) {
      await prisma.whatsAppCampaignRecipient.update({ where: { id: row.id }, data: { status: "FAILED", reason: built.message } })
      result.failed++
      return
    }
    const sent = await sendWhatsAppTemplate({ organizationId: campaign.organizationId, accountId: campaign.accountId, to: row.phone, name: snapshot.name, language: snapshot.language, components: built.components, leadId: row.leadId, sentById: null, preview: renderBody(snapshot.content, values) })
    if (sent.ok) {
      await prisma.whatsAppCampaignRecipient.update({ where: { id: row.id }, data: { status: "SENT", sentAt: new Date(), messageId: sent.message.id, reason: null } })
      result.sent++
    } else if (sent.code === "NOT_ON_WHATSAPP") {
      await prisma.whatsAppCampaignRecipient.update({ where: { id: row.id }, data: { status: "SKIPPED", reason: "NOT_ON_WHATSAPP", messageId: sent.saved?.id ?? null } })
      result.skipped++
    } else {
      // A problem that may pass (Meta slowed us down, a timeout) gets another try later; anything else is final for this person.
      const retry = row.attempts < MAX_ATTEMPTS && (sent.code === "FAILED" && /too many|try again|did not answer|could not reach/i.test(sent.message))
      await prisma.whatsAppCampaignRecipient.update({ where: { id: row.id }, data: retry ? { status: "PENDING", claimedAt: null, reason: sent.message.slice(0, 200) } : { status: "FAILED", reason: sent.message.slice(0, 200), messageId: sent.saved?.id ?? null } })
      if (!retry) result.failed++
    }
  }
  for (const part of chunks(rows, PARALLEL)) await Promise.all(part.map(work))

  const open = await prisma.whatsAppCampaignRecipient.count({ where: { campaignId: campaign.id, status: { in: ["PENDING", "SENDING"] } } })
  if (open === 0) {
    const finished = await prisma.whatsAppCampaign.updateMany({ where: { id: campaign.id, status: "SENDING" }, data: { status: "COMPLETED", completedAt: new Date() } })
    result.done = true
    if (finished.count > 0 && campaign.createdById) {
      const [sent, failed] = await Promise.all([
        prisma.whatsAppCampaignRecipient.count({ where: { campaignId: campaign.id, status: "SENT" } }),
        prisma.whatsAppCampaignRecipient.count({ where: { campaignId: campaign.id, status: "FAILED" } }),
      ])
      await notify({
        recipientId: campaign.createdById,
        organizationId: campaign.organizationId,
        type: "whatsapp_campaign_done",
        title: `Campaign “${campaign.name}” has finished`,
        body: `${sent.toLocaleString("en-IN")} sent${failed ? `, ${failed.toLocaleString("en-IN")} failed` : ""}. Open it to see who read it.`,
        href: `/dashboard/whatsapp/campaigns/${campaign.id}`,
        dedupeKey: `wa-campaign-done:${campaign.id}`,
      }).catch(() => undefined)
    }
  }
  return result
}
