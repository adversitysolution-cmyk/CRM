/** What became of the leads a plan was given, so an owner can see whether it works and how long it needs. Pure, so it can be tested. */

export type OutcomeRow = { status: string; enrolledAt: Date; boughtAt: Date | null }

export type PlanOutcomes = {
  joined: number
  /** Still being followed up (running, waiting or on hold). */
  running: number
  bought: number
  boughtPercent: number | null
  /** Of the people who bought: how many days after joining the plan half of them did, and how many days it took for 8 in 10. Null until someone buys. */
  medianDaysToBuy: number | null
  eightInTenByDay: number | null
}

const LIVE = ["ACTIVE", "WAITING", "ON_HOLD"]

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))
  return sorted[index]
}

export function summarisePlanOutcomes(rows: OutcomeRow[]): PlanOutcomes {
  const days = rows
    .filter((row) => row.boughtAt && row.boughtAt >= row.enrolledAt)
    .map((row) => Math.floor((row.boughtAt!.getTime() - row.enrolledAt.getTime()) / 86_400_000))
    .sort((a, b) => a - b)
  return {
    joined: rows.length,
    running: rows.filter((row) => LIVE.includes(row.status)).length,
    bought: days.length,
    boughtPercent: rows.length ? Math.round((days.length / rows.length) * 100) : null,
    medianDaysToBuy: days.length ? percentile(days, 0.5) : null,
    eightInTenByDay: days.length ? percentile(days, 0.8) : null,
  }
}
