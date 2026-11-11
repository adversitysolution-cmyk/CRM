import { durationMinutes, nodeTypeDef, type JourneyGraph } from "@/lib/journeys/graph"

/** The timetable of a follow-up plan, read from its steps. Pure, so the lists and the lead page agree on "Day 5 of 14". */

export type ScheduleStep = { nodeId: string; type: string; day: number; label: string }

const STEP_LABEL: Record<string, string> = {
  "action.whatsapp": "WhatsApp message",
  "action.email": "Email",
  "action.call_task": "Call task",
  "action.follow_up": "Hand to the owner",
  "action.sms": "Text message",
}

/** On which day (counted from when the lead joined) each step runs, and how many days the whole plan takes. */
export function planSchedule(graph: JourneyGraph): { days: number; steps: ScheduleStep[] } {
  const parents = new Map<string, string[]>()
  for (const edge of graph.edges) parents.set(edge.target, [...(parents.get(edge.target) ?? []), edge.source])
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const dayAt = new Map<string, number>()
  const resolve = (id: string, guard = 0): number => {
    if (dayAt.has(id)) return dayAt.get(id)!
    if (guard > 200) return 0
    let best = 0
    for (const parent of parents.get(id) ?? []) {
      const node = byId.get(parent)
      const wait = node?.type === "rule.wait" ? durationMinutes(node.config as { amount: number; unit: "minutes" | "hours" | "days" }) / 1440 : 0
      best = Math.max(best, resolve(parent, guard + 1) + wait)
    }
    dayAt.set(id, best)
    return best
  }
  const steps: ScheduleStep[] = []
  let days = 0
  for (const node of graph.nodes) {
    const day = resolve(node.id)
    days = Math.max(days, day)
    const def = nodeTypeDef(node.type)
    if (def?.category === "action" && node.type !== "action.end") steps.push({ nodeId: node.id, type: node.type, day: Math.round(day * 10) / 10, label: STEP_LABEL[node.type] ?? def.label })
  }
  steps.sort((a, b) => a.day - b.day)
  return { days: Math.ceil(days - 1e-9), steps }
}

/** "Day 5" for a lead that joined at `joinedAt`. Day 0 is the day they joined. */
export function dayOfPlan(joinedAt: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - joinedAt.getTime()) / 86_400_000))
}
