import type { Prisma } from "@prisma/client"

export type LeadHealth = "HOT" | "WARM" | "COLD" | "STALE"

/** Lower sorts first — what a telecaller should work through top to bottom. */
export const HEALTH_PRIORITY: Record<LeadHealth, number> = {
  HOT: 0,
  STALE: 1,
  WARM: 2,
  COLD: 3,
}

export const HEALTH_LABEL: Record<LeadHealth, string> = {
  HOT: "Hot",
  WARM: "Warm",
  COLD: "Cold",
  STALE: "Stale",
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Database equivalent of classifyLeadHealth. Keeping this beside the pure
 * classifier prevents paginated admin/report filters from loading an entire
 * organization and filtering it in memory.
 */
export function leadHealthWhere(
  health: LeadHealth,
  now: Date = new Date(),
): Prisma.LeadWhereInput {
  const oneDayAgo = new Date(now.getTime() - DAY_MS)
  const threeDaysAgo = new Date(now.getTime() - 3 * DAY_MS)
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS)
  const fourteenDaysAgo = new Date(now.getTime() - 14 * DAY_MS)
  const active: Prisma.LeadWhereInput = {
    OR: [
      { pipelineStage: { is: { isWonStage: false, isLostStage: false } } },
      { stageId: null, stage: { notIn: ["CONVERTED", "NOT_INTERESTED", "LOST"] } },
    ],
  }

  const stale: Prisma.LeadWhereInput = {
    OR: [
      { nextFollowUpAt: { lt: threeDaysAgo } },
      { lastContactedAt: null, receivedAt: { lt: threeDaysAgo } },
      {
        receivedAt: { lt: fourteenDaysAgo },
        stageChanges: { none: { createdAt: { gte: fourteenDaysAgo } } },
      },
    ],
  }
  const hot: Prisma.LeadWhereInput = {
    AND: [
      { NOT: stale },
      {
        OR: [
          { nextFollowUpAt: { gte: threeDaysAgo, lte: now } },
          { lastContactedAt: null, receivedAt: { gte: oneDayAgo } },
        ],
      },
    ],
  }
  const warm: Prisma.LeadWhereInput = {
    AND: [
      { NOT: stale },
      { NOT: hot },
      { lastContactedAt: { gte: sevenDaysAgo } },
    ],
  }

  const selected = health === "STALE"
    ? stale
    : health === "HOT"
      ? hot
      : health === "WARM"
        ? warm
        : { AND: [{ NOT: stale }, { NOT: hot }, { NOT: warm }] }
  return { AND: [active, selected] }
}

/**
 * Priority-ordered rules, first match wins — explainable over a black-box
 * score, since a telecaller needs to trust why a lead jumped the queue.
 * STALE is checked before HOT: a lead overdue by more than 3 days is being
 * neglected, which matters more than "technically has a follow-up due".
 */
export function classifyLeadHealth(
  input: {
    receivedAt: Date
    lastContactedAt: Date | null
    nextFollowUpAt: Date | null
    stageEnteredAt: Date
  },
  now: Date = new Date()
): { health: LeadHealth; reason: string } {
  const daysSince = (d: Date) => (now.getTime() - d.getTime()) / DAY_MS
  const daysSinceReceived = daysSince(input.receivedAt)
  const daysSinceContact = input.lastContactedAt ? daysSince(input.lastContactedAt) : null
  const daysInStage = daysSince(input.stageEnteredAt)
  const overdueDays = input.nextFollowUpAt ? daysSince(input.nextFollowUpAt) : null

  if (overdueDays !== null && overdueDays > 3) {
    return { health: "STALE", reason: `Follow-up overdue by ${Math.floor(overdueDays)} days` }
  }
  if (daysSinceContact === null && daysSinceReceived > 3) {
    return { health: "STALE", reason: `Received ${Math.floor(daysSinceReceived)} days ago, never contacted` }
  }
  if (daysInStage > 14) {
    return { health: "STALE", reason: `Sitting in this stage for ${Math.floor(daysInStage)} days` }
  }

  if (overdueDays !== null && overdueDays >= 0) {
    return { health: "HOT", reason: "Follow-up is due" }
  }
  if (daysSinceContact === null && daysSinceReceived <= 1) {
    return { health: "HOT", reason: "New lead, not yet contacted" }
  }

  if (daysSinceContact !== null && daysSinceContact <= 7) {
    return { health: "WARM", reason: "Contacted within the last week" }
  }

  return { health: "COLD", reason: "No recent contact, nothing urgent due" }
}
