/**
 * Which stages a telecaller may move a lead into. The pipeline decides, not the call form:
 *  - the stage the lead is in now,
 *  - every stage the pipeline gives to telecallers (their own working stages),
 *  - won / lost stages that leave the lead with the same person,
 *  - and exactly one hand-off: the next stage that belongs to a team (that is "push to the next stage").
 * Stages further down that belong to a team are not shown, because the lead has left the telecaller by then.
 */
export type AccessStage = {
  id: string
  position: number
  handlerType: "KEEP_CURRENT" | "TELECALLER" | "TEAM"
  handlerTeamId?: string | null
  isWonStage: boolean
  isLostStage: boolean
}

export function telecallerStageIds<T extends AccessStage>(stages: T[], currentStageId: string | null): Set<string> {
  const ordered = [...stages].sort((a, b) => a.position - b.position)
  const current = ordered.find((stage) => stage.id === currentStageId)
  const allowed = new Set<string>()
  if (current) allowed.add(current.id)
  for (const stage of ordered) {
    if (stage.handlerType !== "TEAM") allowed.add(stage.id)
  }
  const handOff = ordered.find((stage) => stage.handlerType === "TEAM" && (!current || stage.position > current.position))
  if (handOff) allowed.add(handOff.id)
  return allowed
}

/**
 * A business team member works only the stages their own team handles in the pipeline, plus the stage the lead
 * is in right now (so the screen can show where it is). Everything earlier or later belongs to someone else.
 */
export function memberStageIds<T extends AccessStage>(stages: T[], teamIds: string[], currentStageId: string | null): Set<string> {
  const allowed = new Set<string>()
  for (const stage of stages) {
    if (stage.handlerType === "TEAM" && stage.handlerTeamId && teamIds.includes(stage.handlerTeamId)) allowed.add(stage.id)
  }
  if (currentStageId) allowed.add(currentStageId)
  return allowed
}
