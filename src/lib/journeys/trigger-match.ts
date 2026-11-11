/**
 * Automatic journey triggers. An event describes something that just happened
 * to one lead; a trigger node decides whether that event starts the journey.
 * Pure, so the matching rules are easy to test.
 */
export type TriggerEvent =
  | { type: "new_lead"; organizationId: string; leadId: string; sourceId: string | null; pipelineId: string | null }
  | { type: "form"; organizationId: string; leadId: string; formId: string }
  | { type: "stage"; organizationId: string; leadId: string; stageId: string }

type TriggerNode = { type: string; config: Record<string, unknown> }

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [])

export function triggerMatches(node: TriggerNode, event: TriggerEvent): boolean {
  const config = node.config
  switch (event.type) {
    case "new_lead": {
      if (node.type !== "trigger.new_lead") return false
      const sourceIds = strings(config.sourceIds)
      if (sourceIds.length && (!event.sourceId || !sourceIds.includes(event.sourceId))) return false
      const pipelineId = typeof config.pipelineId === "string" ? config.pipelineId : null
      return !pipelineId || event.pipelineId === pipelineId
    }
    case "form": {
      if (node.type !== "trigger.form") return false
      const formId = typeof config.formId === "string" ? config.formId : null
      return !formId || formId === event.formId   // no form chosen = any form
    }
    case "stage":
      return node.type === "trigger.stage" && typeof config.stageId === "string" && config.stageId === event.stageId
  }
}
