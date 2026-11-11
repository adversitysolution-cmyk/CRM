import { describe, expect, it } from "vitest"
import { summarisePlanOutcomes } from "@/lib/journeys/plan-outcomes"

const day = (n: number) => new Date(Date.UTC(2026, 9, 1 + n))
const row = (status: string, boughtAfterDays: number | null) => ({ status, enrolledAt: day(0), boughtAt: boughtAfterDays === null ? null : day(boughtAfterDays) })

describe("plan results", () => {
  it("counts who joined, who is still being followed up and who bought", () => {
    const result = summarisePlanOutcomes([row("ACTIVE", null), row("ON_HOLD", null), row("COMPLETED", null), row("EXITED", 6), row("EXITED", 9)])
    expect(result).toMatchObject({ joined: 5, running: 2, bought: 2, boughtPercent: 40 })
  })
  it("says how long buyers take: the middle one, and the day by which 8 in 10 had bought", () => {
    const buyers = [2, 3, 4, 5, 6, 7, 8, 9, 10, 20].map((d) => row("EXITED", d))
    const result = summarisePlanOutcomes(buyers)
    expect(result.medianDaysToBuy).toBe(6)
    expect(result.eightInTenByDay).toBe(9)
  })
  it("shows nothing instead of zeros before anyone has bought or when nobody joined", () => {
    expect(summarisePlanOutcomes([row("ACTIVE", null)])).toMatchObject({ bought: 0, medianDaysToBuy: null, eightInTenByDay: null })
    expect(summarisePlanOutcomes([])).toMatchObject({ joined: 0, boughtPercent: null, medianDaysToBuy: null })
  })
  it("ignores a purchase dated before the lead joined the plan", () => {
    expect(summarisePlanOutcomes([{ status: "EXITED", enrolledAt: day(5), boughtAt: day(2) }]).bought).toBe(0)
  })
  it("counts a same-day purchase as day 0", () => {
    expect(summarisePlanOutcomes([row("EXITED", 0)]).medianDaysToBuy).toBe(0)
  })
})
