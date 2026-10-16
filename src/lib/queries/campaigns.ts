import "server-only"
import { prisma } from "@/lib/db"
import { Prisma, type CampaignStatus } from "@prisma/client"
import { campaignPublicBase, campaignToken, composeCampaignEmail } from "@/lib/campaign-delivery"
import { parseCampaignSettings } from "@/lib/campaign-settings"

const PAGE_SIZE = 20

export async function listCampaignLibrary(
  organizationId: string,
  filters: { q?: string; status?: CampaignStatus; folderId?: string; tagId?: string; page?: number }
) {
  const where = {
    organizationId,
    channel: "EMAIL" as const,
    ...(filters.q ? { name: { contains: filters.q, mode: "insensitive" as const } } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.folderId ? { folderId: filters.folderId } : {}),
    ...(filters.tagId ? { tags: { some: { tagId: filters.tagId } } } : {}),
  }
  const page = Math.max(1, filters.page || 1)
  const [total, campaigns, folders, tags] = await Promise.all([
    prisma.campaign.count({ where }),
    prisma.campaign.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, name: true, status: true, createdAt: true, updatedAt: true, scheduledAt: true, completedAt: true,
        folderId: true, folder: { select: { name: true } },
        tags: { select: { tagId: true, tag: { select: { name: true } } } },
        _count: { select: { recipients: true } },
      },
    }),
    prisma.campaignFolder.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.campaignTag.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ])
  return { campaigns, folders, tags, total, page, pageSize: PAGE_SIZE }
}

export async function getEmailCampaign(organizationId: string, id: string) {
  return prisma.campaign.findFirst({
    where: { id, organizationId, channel: "EMAIL" },
    include: {
      folder: { select: { id: true, name: true } },
      tags: { select: { tag: { select: { id: true, name: true } } } },
      email: true,
      _count: { select: { recipients: true } },
    },
  })
}

export async function getCampaignOrganizationOptions(organizationId: string) {
  const [folders, tags] = await Promise.all([
    prisma.campaignFolder.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.campaignTag.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ])
  return { folders, tags }
}

export async function getEmailCampaignReport(organizationId: string, campaignId: string, filters: { q?: string; activity?: string; page?: number } = {}) {
  const campaign = await getEmailCampaign(organizationId, campaignId)
  if (!campaign) return null
  const page = Math.max(1, filters.page || 1)
  const where: Prisma.CampaignRecipientWhereInput = { campaignId,
    ...(filters.q ? { OR: [{ name: { contains: filters.q, mode: "insensitive" } }, { email: { contains: filters.q, mode: "insensitive" } }] } : {}),
    ...(filters.activity === "FAILED" ? { status: "FAILED" } : {}),
    ...(["OPENED", "CLICKED", "UNSUBSCRIBED"].includes(filters.activity || "") ? { events: { some: { type: filters.activity as "OPENED" | "CLICKED" | "UNSUBSCRIBED" } } } : {}),
  }
  const [statusCounts, eventCounts, recipients, recipientTotal] = await Promise.all([
    prisma.campaignRecipient.groupBy({ by: ["status"], where: { campaignId }, _count: { _all: true } }),
    prisma.$queryRaw<{ opens: number; clicks: number; totalClicks: number; unsubscribed: number }[]>(Prisma.sql`
      SELECT count(DISTINCT CASE WHEN e."type" = 'OPENED' THEN e."recipientId" END)::int AS opens,
             count(DISTINCT CASE WHEN e."type" = 'CLICKED' THEN e."recipientId" END)::int AS clicks,
             count(*) FILTER (WHERE e."type" = 'CLICKED')::int AS "totalClicks",
             count(DISTINCT CASE WHEN e."type" = 'UNSUBSCRIBED' THEN e."recipientId" END)::int AS unsubscribed
      FROM "CampaignEvent" e JOIN "CampaignRecipient" r ON r."id" = e."recipientId"
      WHERE r."campaignId" = ${campaignId}`),
    prisma.campaignRecipient.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25,
      select: { id: true, name: true, email: true, sourceName: true, status: true, sentAt: true, lastError: true,
        events: { select: { type: true, occurredAt: true, url: true }, orderBy: { occurredAt: "desc" }, take: 3 } },
    }),
    prisma.campaignRecipient.count({ where }),
  ])
  const status = Object.fromEntries(statusCounts.map((row) => [row.status, row._count._all]))
  const previewHtml = campaign.email ? composeCampaignEmail(campaign.email, { id: "preview", name: "Preview", email: "preview@example.com" }, campaign.name).html : ""
  const settings = parseCampaignSettings(campaign.email?.settings)
  const shareUrl = `${campaignPublicBase()}/campaigns/share/${campaignId}?token=${campaignToken("share", campaignId)}`
  return { campaign, status, events: eventCounts[0] ?? { opens: 0, clicks: 0, totalClicks: 0, unsubscribed: 0 }, recipients, recipientTotal, recipientPage: page, filters: { q: filters.q ?? "", activity: filters.activity ?? "" }, previewHtml,
    shareUrl, social: { title: settings.shareTitle || campaign.name, description: settings.shareDescription, imageUrl: settings.shareImageUrl } }
}
