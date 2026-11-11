import "server-only"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"

const OPEN: Prisma.LeadWhereInput = {
  // Inactive leads are set aside: they are not part of anyone's day until they come back.
  dormantAt: null,
  OR: [{ pipelineStage: { isWonStage: false, isLostStage: false } }, { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } }],
}
const LIMIT = 40
const HOLD_NUDGE_HOURS = 48

const select = {
  lastEngagedAt: true,
  id: true,
  name: true,
  sourceName: true,
  receivedAt: true,
  lastContactedAt: true,
  nextFollowUpAt: true,
  awaitingReplySince: true,
  arrivedWhileClosed: true,
  replyDueAt: true,
  replyEscalatedAt: true,
  assignedTo: { select: { name: true } },
  pipelineStage: { select: { name: true, color: true } },
  interestLevel: true,
  interestReason: true,
  interestAt: true,
} satisfies Prisma.LeadSelect

export type TodayLead = Prisma.LeadGetPayload<{ select: typeof select }>

export type TodayLists = {
  /** A journey flagged them as keen (for example after several email clicks). Very interested first, then newest. They come before everything else. */
  keen: TodayLead[]
  /** Customers who wrote and are waiting for an answer, oldest first. Overnight messages come before the rest. */
  waiting: TodayLead[]
  /** They opened a link we sent and nobody has spoken to them since. */
  interested: TodayLead[]
  followUps: TodayLead[]
  /** Automatic messages were put on hold for these and nobody has resumed them for a couple of days. */
  onHold: TodayLead[]
  untouched: TodayLead[]
  noNextStep: TodayLead[]
  /** Managers only. */
  unowned: TodayLead[]
}

/** Everything a person should work through, in the order to do it. A worker sees their own leads; owners and admins see the whole team's. */
export async function getTodayLists(input: { organizationId: string; userId: string; manager: boolean; now?: Date }): Promise<TodayLists> {
  const now = input.now ?? new Date()
  const scope: Prisma.LeadWhereInput = { organizationId: input.organizationId, ...(input.manager ? {} : { assignedToId: input.userId }) }
  // A worker's scope already pins the owner, so "has an owner" is only added for managers. Spreading `assignedToId` after `scope` would replace that pin.
  const owned: Prisma.LeadWhereInput = input.manager ? { assignedToId: { not: null } } : {}
  const [keen, waiting, interested, onHold, followUps, untouched, noNextStep, unowned] = await Promise.all([
    prisma.lead.findMany({ where: { ...scope, ...OPEN, interestLevel: { not: null } }, select, orderBy: [{ interestLevel: { sort: "asc", nulls: "last" } }, { interestAt: "desc" }], take: LIMIT }),
    prisma.lead.findMany({ where: { ...scope, ...OPEN, awaitingReplySince: { not: null } }, select, orderBy: [{ arrivedWhileClosed: "desc" }, { awaitingReplySince: "asc" }], take: LIMIT }),
    prisma.lead.findMany({ where: { ...scope, ...OPEN, awaitingReplySince: null, lastEngagedAt: { gt: new Date(now.getTime() - 48 * 3_600_000) }, AND: [{ OR: [{ lastContactedAt: null }, { lastContactedAt: { lt: prisma.lead.fields.lastEngagedAt } }] }] }, select, orderBy: { lastEngagedAt: "desc" }, take: LIMIT }),
    prisma.lead.findMany({ where: { ...scope, ...OPEN, awaitingReplySince: null, journeyEnrollments: { some: { status: "ON_HOLD", heldAt: { lt: new Date(now.getTime() - HOLD_NUDGE_HOURS * 3_600_000) } } } }, select, orderBy: { receivedAt: "asc" }, take: LIMIT }),
    prisma.lead.findMany({ where: { ...scope, ...OPEN, awaitingReplySince: null, nextFollowUpAt: { lte: now } }, select, orderBy: { nextFollowUpAt: "asc" }, take: LIMIT }),
    prisma.lead.findMany({ where: { ...scope, ...OPEN, ...owned, awaitingReplySince: null, lastContactedAt: null, OR: [{ nextFollowUpAt: null }, { nextFollowUpAt: { gt: now } }] }, select, orderBy: { receivedAt: "asc" }, take: LIMIT }),
    prisma.lead.findMany({ where: { ...scope, ...OPEN, ...owned, stageId: { not: null }, awaitingReplySince: null, lastContactedAt: { not: null }, nextFollowUpAt: null }, select, orderBy: { lastContactedAt: "asc" }, take: LIMIT }),
    input.manager ? prisma.lead.findMany({ where: { organizationId: input.organizationId, ...OPEN, assignedToId: null }, select, orderBy: { receivedAt: "asc" }, take: LIMIT }) : Promise.resolve([]),
  ])
  return { keen, waiting, interested, onHold, followUps, untouched, noNextStep, unowned }
}

export const TODAY_LIMIT = LIMIT
