import { describe, expect, it } from "vitest"
import { memberStageIds, telecallerStageIds } from "@/lib/stage-access"
import { defaultFollowUpDays, isUnreached, suggestedStageId } from "@/lib/call-outcome"

const stage = (id: string, position: number, handlerType: "KEEP_CURRENT" | "TELECALLER" | "TEAM", extra: Partial<{ isWonStage: boolean; isLostStage: boolean }> = {}) => ({ id, position, handlerType, isWonStage: false, isLostStage: false, ...extra })

describe("telecaller stage access", () => {
  const stages = [
    stage("new", 0, "TELECALLER"),
    stage("attempted", 1, "TELECALLER"),
    stage("contacted", 2, "TELECALLER"),
    stage("meeting", 3, "TEAM"),
    stage("proposal", 4, "TEAM"),
    stage("won", 5, "KEEP_CURRENT", { isWonStage: true }),
    stage("lost", 6, "KEEP_CURRENT", { isLostStage: true }),
  ]
  it("sees own stages, won/lost that keep the lead, and only the next hand-off", () => {
    const allowed = telecallerStageIds(stages, "attempted")
    expect([...allowed].sort()).toEqual(["attempted", "contacted", "lost", "meeting", "new", "won"].sort())
    expect(allowed.has("proposal")).toBe(false)
  })
  it("still sees the stage the lead is in", () => {
    expect(telecallerStageIds(stages, "proposal").has("proposal")).toBe(true)
  })
})

describe("call outcomes", () => {
  const pipeline = [
    { id: "new", name: "New", isWonStage: false, isLostStage: false },
    { id: "att", name: "Attempted", isWonStage: false, isLostStage: false },
    { id: "con", name: "Contacted", isWonStage: false, isLostStage: false },
    { id: "fol", name: "Follow-up", isWonStage: false, isLostStage: false },
    { id: "won", name: "Converted", isWonStage: true, isLostStage: false },
    { id: "ni", name: "Not interested", isWonStage: false, isLostStage: true },
  ]
  it("suggests the stage that fits", () => {
    expect(suggestedStageId("SWITCHED_OFF", pipeline)).toBe("att")
    expect(suggestedStageId("NOT_ANSWERED", pipeline)).toBe("att")
    expect(suggestedStageId("CONNECTED", pipeline)).toBe("con")
    expect(suggestedStageId("CALLBACK_REQUESTED", pipeline)).toBe("fol")
    expect(suggestedStageId("CONVERTED", pipeline)).toBe("won")
    expect(suggestedStageId("NOT_INTERESTED", pipeline)).toBe("ni")
  })
  it("flags unreached outcomes and pre-fills a next-day follow-up", () => {
    expect(isUnreached("BUSY")).toBe(true)
    expect(isUnreached("CONNECTED")).toBe(false)
    expect(defaultFollowUpDays("NOT_ANSWERED")).toBe(1)
    expect(defaultFollowUpDays("CONNECTED")).toBeNull()
  })
})

describe("business developer stage access", () => {
  const stage = (id: string, position: number, handlerType: "KEEP_CURRENT" | "TELECALLER" | "TEAM", handlerTeamId: string | null = null) => ({ id, position, handlerType, handlerTeamId, isWonStage: false, isLostStage: false })
  const stages = [
    stage("new", 0, "TELECALLER"),
    stage("contacted", 1, "TELECALLER"),
    stage("followup", 2, "TEAM", "bd"),
    stage("converted", 3, "TEAM", "bd"),
    stage("other-team", 4, "TEAM", "finance"),
  ]
  it("sees only the stages their own team handles", () => {
    const allowed = memberStageIds(stages, ["bd"], "followup")
    expect([...allowed].sort()).toEqual(["converted", "followup"])
  })
  it("never sees New, Contacted or another team's stages", () => {
    const allowed = memberStageIds(stages, ["bd"], "followup")
    for (const hidden of ["new", "contacted", "other-team"]) expect(allowed.has(hidden)).toBe(false)
  })
})
