import { prisma } from "@/lib/db"
import { isAuthorizedCronRequest } from "@/lib/cron-auth"
import { notify } from "@/lib/notifications"
import { getWaitingBySource } from "@/lib/queries/waiting-leads"
import { formatDateInZone } from "@/lib/timezone"

export const dynamic = "force-dynamic"

/** Local hour (in each workspace's own time zone) after which the morning note may be sent. */
const MORNING_HOUR = 9

const localHour = (date: Date, timeZone: string) =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hour12: false }).format(date)) % 24

/**
 * Meant to be called every hour. Once per day, after 9am in each workspace's own time zone, it leaves
 * every owner and admin ONE in-app note saying how many leads are still waiting to be added to a pipeline.
 * A workspace with nothing waiting is never bothered, and calling it again the same day does nothing.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })

  const now = new Date()
  const organizations = await prisma.organization.findMany({
    where: { subscriptionStatus: { not: "SUSPENDED" }, leads: { some: { pipelineId: null } } },
    select: { id: true, timezone: true },
  })

  let notified = 0
  for (const organization of organizations) {
    if (localHour(now, organization.timezone) < MORNING_HOUR) continue
    const day = formatDateInZone(now, organization.timezone)
    const { total, sources } = await getWaitingBySource(organization.id)
    if (!total) continue
    const top = sources.slice(0, 3).map((source) => `${source.count} from ${source.sourceName}`).join(", ")
    const oldestDays = Math.floor((now.getTime() - Math.min(...sources.map((source) => source.oldest.getTime()))) / 86_400_000)
    const recipients = await prisma.membership.findMany({
      where: { organizationId: organization.id, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } },
      select: { userId: true },
    })
    for (const { userId } of recipients) {
      const dedupeKey = `waiting-leads:${userId}:${day}`
      // One per person per day: never refresh an existing note, so a re-run can't nag.
      if (await prisma.notification.findUnique({ where: { dedupeKey }, select: { id: true } })) continue
      await notify({
        recipientId: userId,
        organizationId: organization.id,
        type: "LEADS_WAITING",
        title: `${total} lead${total === 1 ? " is" : "s are"} waiting for a pipeline`,
        body: `${top}${sources.length > 3 ? " and more" : ""}.${oldestDays > 0 ? ` The oldest has waited ${oldestDays} day${oldestDays === 1 ? "" : "s"}.` : ""} Add them to a pipeline so someone can work on them.`,
        href: "/dashboard/leads?pipeline=none",
        dedupeKey,
      })
      notified++
    }
  }
  return Response.json({ ok: true, organizationsChecked: organizations.length, notified })
}
