/**
 * What a call outcome means for the lead, the way a sales team works it:
 *  - nobody picked up (not answered, busy, switched off) -> the lead is "attempted" and needs another try soon
 *  - wrong number -> the number is fixed, or the lead is parked with a reason
 *  - connected / callback requested -> a real conversation, so a dated next step
 *  - converted -> won; not interested -> closed out
 * The stage names come from the pipeline, so suggestions match on the name and fall back to the stage type.
 */
export type OutcomeStage = { id: string; name: string; isWonStage: boolean; isLostStage: boolean }

/** Outcomes where nobody was actually spoken to. A lead cannot be won on these. */
export const UNREACHED_OUTCOMES = ["NOT_ANSWERED", "BUSY", "SWITCHED_OFF", "WRONG_NUMBER"] as const
export const isUnreached = (outcome: string) => (UNREACHED_OUTCOMES as readonly string[]).includes(outcome)

const open = (stage: OutcomeStage) => !stage.isWonStage && !stage.isLostStage

export function suggestedStageId(outcome: string, stages: OutcomeStage[]): string | null {
  const byName = (pattern: RegExp) => stages.find((stage) => open(stage) && pattern.test(stage.name))?.id ?? null
  switch (outcome) {
    case "NOT_ANSWERED":
    case "BUSY":
    case "SWITCHED_OFF":
    case "WRONG_NUMBER":
      return byName(/attempt|no answer|not reach|unreach|rnr/i)
    case "CONNECTED":
      return byName(/contact/i)
    case "CALLBACK_REQUESTED":
      return byName(/follow/i)
    case "CONVERTED":
      return stages.find((stage) => stage.isWonStage)?.id ?? null
    case "NOT_INTERESTED":
      return stages.find((stage) => /not interested/i.test(stage.name))?.id ?? stages.find((stage) => stage.isLostStage)?.id ?? null
    default:
      return null
  }
}

/** Days until the follow-up the form pre-fills, when the outcome implies "try again soon". */
export function defaultFollowUpDays(outcome: string): number | null {
  return outcome === "NOT_ANSWERED" || outcome === "BUSY" || outcome === "SWITCHED_OFF" ? 1 : null
}

export const OUTCOME_HELP: Record<string, string> = {
  CONNECTED: "You spoke to them. Note what matters and set the next step.",
  NOT_ANSWERED: "Nobody picked up. The lead moves to Attempted and you try again tomorrow.",
  BUSY: "They could not talk. The lead stays in Attempted. Try again soon.",
  SWITCHED_OFF: "The phone was off. The lead moves to Attempted and you try again tomorrow.",
  WRONG_NUMBER: "This number is not theirs. Enter the correct number, or say why there is none.",
  CALLBACK_REQUESTED: "They asked to be called back. Set the date and time they gave you.",
  CONVERTED: "They agreed. The lead moves to a won stage.",
  NOT_INTERESTED: "They said no. Choose the reason so it is not called again.",
}
