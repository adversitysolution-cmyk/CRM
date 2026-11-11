import "server-only"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"

const OPEN: Prisma.LeadWhereInput = {
  dormantAt: null,
  OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } }],
}

export type BoardPerson = {
  userId: string
  name: string
  title: string | null
  role: "TELECALLER" | "MEMBER"
  active: boolean
  available: boolean
  open: number
  waiting: number
  /** Customers who wrote to this person and are past the reply deadline. */
  late: number
  oldestWaitingSince: Date | null
  followUpsDue: number
  untouched: number
  noNextStep: number
  onHold: number
  lastActiveAt: Date | null
}

export type TeamBoard = {
  people: BoardPerson[]
  totals: { unowned: number; waiting: number; late: number; overnight: number; onHold: number }
  longestWaiting: { id: string; name: string | null; owner: string | null; since: Date; late: boolean; overnight: boolean }[]
}

/** Who is doing what right now: everyone's live workload, who has customers waiting, and who has gone quiet. One call, a handful of grouped counts. */
export async function getTeamBoard(organizationId: string, now = new Date()): Promise<TeamBoard> {
  const members = await prisma.membership.findMany({
    where: { organizationId, role: { in: ["TELECALLER", "MEMBER"] } },
    select: { userId: true, role: true, title: true, availableForLeads: true, user: { select: { name: true, active: true } } },
    orderBy: { createdAt: "asc" },
  })
  const ids = members.map((member) => member.userId)
  const mine: Prisma.LeadWhereInput = { organizationId, assignedToId: { in: ids }, ...OPEN }
  const count = (extra: Prisma.LeadWhereInput) => prisma.lead.groupBy({ by: ["assignedToId"], where: { ...mine, ...extra }, _count: { _all: true }, _min: { awaitingReplySince: true } })
  const [open, waiting, late, followUps, untouched, noNextStep, onHold, calls, messages, unowned, overnight, totalOnHold, longest] = await Promise.all([
    count({}),
    count({ awaitingReplySince: { not: null } }),
    count({ awaitingReplySince: { not: null }, replyDueAt: { lt: now } }),
    count({ awaitingReplySince: null, nextFollowUpAt: { lte: now } }),
    count({ awaitingReplySince: null, lastContactedAt: null }),
    count({ awaitingReplySince: null, stageId: { not: null }, lastContactedAt: { not: null }, nextFollowUpAt: null }),
    count({ journeyEnrollments: { some: { status: "ON_HOLD" } } }),
    prisma.callLog.groupBy({ by: ["calledById"], where: { organizationId, calledById: { in: ids } }, _max: { createdAt: true } }),
    prisma.leadMessage.groupBy({ by: ["sentById"], where: { organizationId, sentById: { in: ids } }, _max: { createdAt: true } }),
    prisma.lead.count({ where: { organizationId, assignedToId: null, ...OPEN } }),
    prisma.lead.count({ where: { organizationId, ...OPEN, awaitingReplySince: { not: null }, arrivedWhileClosed: true } }),
    prisma.lead.count({ where: { organizationId, ...OPEN, journeyEnrollments: { some: { status: "ON_HOLD" } } } }),
    prisma.lead.findMany({ where: { organizationId, ...OPEN, awaitingReplySince: { not: null } }, orderBy: { awaitingReplySince: "asc" }, take: 6, select: { id: true, name: true, awaitingReplySince: true, replyDueAt: true, arrivedWhileClosed: true, assignedTo: { select: { name: true } } } }),
  ])
  const by = <T extends { _count: { _all: number } }>(rows: T[], key: (row: T) => string | null) => new Map(rows.map((row) => [key(row), row]))
  const maps = { open: by(open, (r) => r.assignedToId), waiting: by(waiting, (r) => r.assignedToId), late: by(late, (r) => r.assignedToId), followUps: by(followUps, (r) => r.assignedToId), untouched: by(untouched, (r) => r.assignedToId), noNextStep: by(noNextStep, (r) => r.assignedToId), onHold: by(onHold, (r) => r.assignedToId) }
  const callAt = new Map(calls.map((row) => [row.calledById, row._max.createdAt]))
  const messageAt = new Map(messages.map((row) => [row.sentById, row._max.createdAt]))
  const people = members.map((member): BoardPerson => {
    const n = (map: Map<string | null, { _count: { _all: number } }>) => map.get(member.userId)?._count._all ?? 0
    const times = [callAt.get(member.userId), messageAt.get(member.userId)].filter((time): time is Date => !!time)
    return {
      userId: member.userId,
      name: member.user.name,
      title: member.title,
      role: member.role as "TELECALLER" | "MEMBER",
      active: member.user.active,
      available: member.availableForLeads,
      open: n(maps.open),
      waiting: n(maps.waiting),
      late: n(maps.late),
      oldestWaitingSince: maps.waiting.get(member.userId)?._min.awaitingReplySince ?? null,
      followUpsDue: n(maps.followUps),
      untouched: n(maps.untouched),
      noNextStep: n(maps.noNextStep),
      onHold: n(maps.onHold),
      lastActiveAt: times.length ? new Date(Math.max(...times.map((time) => time.getTime()))) : null,
    }
  })
  return {
    people,
    totals: { unowned, waiting: people.reduce((sum, person) => sum + person.waiting, 0), late: people.reduce((sum, person) => sum + person.late, 0), overnight, onHold: totalOnHold },
    longestWaiting: longest.map((lead) => ({ id: lead.id, name: lead.name, owner: lead.assignedTo?.name ?? null, since: lead.awaitingReplySince as Date, late: !!lead.replyDueAt && lead.replyDueAt < now, overnight: lead.arrivedWhileClosed })),
  }
}
