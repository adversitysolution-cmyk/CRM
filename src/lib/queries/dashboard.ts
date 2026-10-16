import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { addDays, formatDateInZone, zonedDayStartUtc } from "@/lib/timezone"

const clock = (date: Date, timeZone: string) => new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }).format(date)

export type CalendarEvent = {
  id: string
  kind: "meeting" | "followup" | "campaign"
  /** Day in the workspace's time zone, as YYYY-MM-DD. */
  day: string
  time: string
  /** Exact moment, for ordering. */
  at: string
  title: string
  detail: string
  href: string
}

export type DashboardSummary = {
  sources: number
  leads: { total: number; today: number; last7: number; unassigned: number }
  pipeline: { openCount: number; openValue: number; wonCount: number; wonValue: number }
  campaigns: { sent30: number; opened30: number; scheduled: number }
  journeys: { live: number; inProgress: number; needRetry: number }
  forms: { published: number; submissions7: number }
  meetings: { today: number; next7: number; next30: number }
}

const num = (value: unknown) => Number(value ?? 0)

/**
 * Every figure the overview needs, in one database round trip: the database is often a
 * network hop away, so one statement is far faster than a dozen small ones.
 */
/** `hostId` limits the meeting counts to one person's own meetings. Owners and admins see only their own, never a colleague's. */
export async function getDashboardSummary(organizationId: string, timeZone: string, hostId?: string): Promise<DashboardSummary> {
  const hostOnly = hostId ? Prisma.sql`AND "hostId" = ${hostId}` : Prisma.empty
  const now = new Date()
  const todayKey = formatDateInZone(now, timeZone)
  const todayStart = zonedDayStartUtc(todayKey, timeZone)
  const tomorrowStart = zonedDayStartUtc(addDays(todayKey, 1), timeZone)
  const last7Start = zonedDayStartUtc(addDays(todayKey, -6), timeZone)
  const next7End = zonedDayStartUtc(addDays(todayKey, 8), timeZone)
  const next30End = zonedDayStartUtc(addDays(todayKey, 31), timeZone)
  const last30Start = zonedDayStartUtc(addDays(todayKey, -29), timeZone)

  const [row] = await prisma.$queryRaw<Record<string, bigint | number | null>[]>`
    SELECT
      (SELECT COUNT(*) FROM "LeadSource" WHERE "organizationId" = ${organizationId}) AS sources_count,
      (SELECT COUNT(*) FROM "Lead" WHERE "organizationId" = ${organizationId}) AS leads_total,
      (SELECT COUNT(*) FROM "Lead" WHERE "organizationId" = ${organizationId} AND "receivedAt" >= ${todayStart}) AS leads_today,
      (SELECT COUNT(*) FROM "Lead" WHERE "organizationId" = ${organizationId} AND "receivedAt" >= ${last7Start}) AS leads_last7,
      (SELECT COUNT(*) FROM "Lead" l LEFT JOIN "PipelineStage" s ON s.id = l."stageId"
         WHERE l."organizationId" = ${organizationId} AND l."assignedToId" IS NULL
           AND NOT COALESCE(s."isWonStage", false) AND NOT COALESCE(s."isLostStage", false)) AS leads_unassigned,
      (SELECT COUNT(*) FROM "Lead" l LEFT JOIN "PipelineStage" s ON s.id = l."stageId"
         WHERE l."organizationId" = ${organizationId} AND NOT COALESCE(s."isWonStage", false) AND NOT COALESCE(s."isLostStage", false)) AS open_count,
      (SELECT COALESCE(SUM(l."value"), 0) FROM "Lead" l LEFT JOIN "PipelineStage" s ON s.id = l."stageId"
         WHERE l."organizationId" = ${organizationId} AND NOT COALESCE(s."isWonStage", false) AND NOT COALESCE(s."isLostStage", false)) AS open_value,
      (SELECT COUNT(*) FROM "Lead" l JOIN "PipelineStage" s ON s.id = l."stageId"
         WHERE l."organizationId" = ${organizationId} AND s."isWonStage") AS won_count,
      (SELECT COALESCE(SUM(l."value"), 0) FROM "Lead" l JOIN "PipelineStage" s ON s.id = l."stageId"
         WHERE l."organizationId" = ${organizationId} AND s."isWonStage") AS won_value,
      (SELECT COUNT(*) FROM "CampaignRecipient" r JOIN "Campaign" c ON c.id = r."campaignId"
         WHERE c."organizationId" = ${organizationId} AND r."sentAt" >= ${last30Start}) AS sent30,
      (SELECT COUNT(DISTINCT e."recipientId") FROM "CampaignEvent" e
         JOIN "CampaignRecipient" r ON r.id = e."recipientId" JOIN "Campaign" c ON c.id = r."campaignId"
         WHERE c."organizationId" = ${organizationId} AND e."type" = 'OPENED' AND e."occurredAt" >= ${last30Start}) AS opened30,
      (SELECT COUNT(*) FROM "Campaign" WHERE "organizationId" = ${organizationId} AND "status" = 'SCHEDULED') AS campaigns_scheduled,
      (SELECT COUNT(*) FROM "Journey" WHERE "organizationId" = ${organizationId} AND "status" = 'ACTIVE') AS journeys_live,
      (SELECT COUNT(*) FROM "JourneyEnrollment" WHERE "organizationId" = ${organizationId} AND "status" IN ('ACTIVE', 'WAITING')) AS journeys_in_progress,
      (SELECT COUNT(*) FROM "JourneyEnrollment" WHERE "organizationId" = ${organizationId} AND "status" = 'FAILED') AS journeys_failed,
      (SELECT COUNT(*) FROM "LeadForm" WHERE "organizationId" = ${organizationId} AND "status" = 'PUBLISHED' AND "deletedAt" IS NULL) AS forms_published,
      (SELECT COUNT(*) FROM "LeadFormSubmission" sub JOIN "LeadForm" f ON f.id = sub."formId"
         WHERE f."organizationId" = ${organizationId} AND sub."submittedAt" >= ${last7Start}) AS forms_submissions7,
      (SELECT COUNT(*) FROM "MeetingBooking" WHERE "organizationId" = ${organizationId} AND "status" = 'CONFIRMED'
         AND "startsAt" >= ${todayStart} AND "startsAt" < ${tomorrowStart} ${hostOnly}) AS meetings_today,
      (SELECT COUNT(*) FROM "MeetingBooking" WHERE "organizationId" = ${organizationId} AND "status" = 'CONFIRMED'
         AND "startsAt" >= ${now} AND "startsAt" < ${next7End} ${hostOnly}) AS meetings_next7,
      (SELECT COUNT(*) FROM "MeetingBooking" WHERE "organizationId" = ${organizationId} AND "status" = 'CONFIRMED'
         AND "startsAt" >= ${now} AND "startsAt" < ${next30End} ${hostOnly}) AS meetings_next30`

  return {
    sources: num(row.sources_count),
    leads: { total: num(row.leads_total), today: num(row.leads_today), last7: num(row.leads_last7), unassigned: num(row.leads_unassigned) },
    pipeline: { openCount: num(row.open_count), openValue: num(row.open_value), wonCount: num(row.won_count), wonValue: num(row.won_value) },
    campaigns: { sent30: num(row.sent30), opened30: num(row.opened30), scheduled: num(row.campaigns_scheduled) },
    journeys: { live: num(row.journeys_live), inProgress: num(row.journeys_in_progress), needRetry: num(row.journeys_failed) },
    forms: { published: num(row.forms_published), submissions7: num(row.forms_submissions7) },
    meetings: { today: num(row.meetings_today), next7: num(row.meetings_next7), next30: num(row.meetings_next30) },
  }
}

/** Meetings, follow-ups and scheduled sends from last month to next month, for the calendar. */
/** `viewerId` limits meetings and follow-ups to that person's own work. Everyone, owner included, sees only their own. */
export async function getCalendarEvents(organizationId: string, timeZone: string, viewerId?: string, options: { campaigns?: boolean } = {}): Promise<{ todayKey: string; events: CalendarEvent[] }> {
  const withCampaigns = options.campaigns !== false
  const now = new Date()
  const todayKey = formatDateInZone(now, timeZone)
  const [year, month] = todayKey.split("-").map(Number)
  const pad = (value: number) => String(value).padStart(2, "0")
  const windowStart = zonedDayStartUtc(`${month === 1 ? year - 1 : year}-${pad(month === 1 ? 12 : month - 1)}-01`, timeZone)
  const windowEnd = zonedDayStartUtc(`${month >= 11 ? year + 1 : year}-${pad(((month + 1) % 12) + 1)}-01`, timeZone)

  const [meetings, followUps, campaigns] = await Promise.all([
    prisma.meetingBooking.findMany({
      where: { organizationId, status: "CONFIRMED", startsAt: { gte: windowStart, lt: windowEnd }, ...(viewerId ? { hostId: viewerId } : {}) },
      orderBy: { startsAt: "asc" },
      take: 300,
      select: { id: true, startsAt: true, guestName: true, meetingType: { select: { name: true } } },
    }),
    prisma.lead.findMany({
      where: { organizationId, ...(viewerId ? { assignedToId: viewerId } : {}), nextFollowUpAt: { gte: windowStart, lt: windowEnd }, pipelineStage: { is: { isWonStage: false, isLostStage: false } } },
      orderBy: { nextFollowUpAt: "asc" },
      take: 300,
      select: { id: true, name: true, nextFollowUpAt: true, assignedTo: { select: { name: true } } },
    }),
    !withCampaigns ? Promise.resolve([]) : prisma.campaign.findMany({
      where: { organizationId, status: "SCHEDULED", scheduledAt: { gte: windowStart, lt: windowEnd } },
      orderBy: { scheduledAt: "asc" },
      take: 100,
      select: { id: true, name: true, scheduledAt: true },
    }),
  ])

  const events: CalendarEvent[] = [
    ...meetings.map((meeting): CalendarEvent => ({
      id: `m-${meeting.id}`, kind: "meeting", day: formatDateInZone(meeting.startsAt, timeZone), time: clock(meeting.startsAt, timeZone), at: meeting.startsAt.toISOString(),
      title: meeting.meetingType.name, detail: `with ${meeting.guestName}`, href: "/dashboard/conversations/meetings/planned",
    })),
    ...followUps.flatMap((lead): CalendarEvent[] => lead.nextFollowUpAt ? [{
      id: `f-${lead.id}`, kind: "followup", day: formatDateInZone(lead.nextFollowUpAt, timeZone), time: clock(lead.nextFollowUpAt, timeZone), at: lead.nextFollowUpAt.toISOString(),
      title: `Follow up with ${lead.name ?? "a lead"}`, detail: lead.assignedTo?.name ? `Assigned to ${lead.assignedTo.name}` : "Not assigned yet", href: `/dashboard/leads?q=${encodeURIComponent(lead.name ?? "")}`,
    }] : []),
    ...campaigns.flatMap((campaign): CalendarEvent[] => campaign.scheduledAt ? [{
      id: `c-${campaign.id}`, kind: "campaign", day: formatDateInZone(campaign.scheduledAt, timeZone), time: clock(campaign.scheduledAt, timeZone), at: campaign.scheduledAt.toISOString(),
      title: campaign.name, detail: "Scheduled email campaign", href: `/dashboard/campaigns/${campaign.id}`,
    }] : []),
  ]
  return { todayKey, events: events.sort((a, b) => a.at.localeCompare(b.at)) }
}
