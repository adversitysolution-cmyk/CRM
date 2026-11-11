import { autoLayout } from "@/lib/journeys/layout"
import type { JourneyGraph } from "@/lib/journeys/graph"

/**
 * Ready-made follow-up plans an owner can start from, then change step by step. A plan is a timetable of "beats".
 * Each beat is something done on a day counted from when the lead joined. Nothing here is fixed: the owner can add,
 * remove and move steps, and the length of the plan is simply where the last step lands.
 *
 * WhatsApp steps come without a template chosen, because a template must be approved by Meta first. The builder
 * lists them as "to fix" until the owner picks one.
 */

export type Beat =
  | { day: number; kind: "whatsapp"; label: string }
  | { day: number; kind: "call"; note: string; dueInHours?: number }
  /** Look at what the lead did: if they opened a link we sent, a person calls now; if they stayed quiet, a gentle message goes out. */
  | { day: number; kind: "reactive"; opened: { note: string; dueInHours?: number }; quiet: { label: string } }
  | { day: number; kind: "handover"; note: string }
  /** The plan simply ends here. Used by nurture plans, where nobody needs to be asked to call. */
  | { day: number; kind: "finish" }

export type PlanPurpose = "FOLLOW_UP" | "NURTURE" | "AFTER_SALES"
export type PlanTemplate = { key: string; purpose: PlanPurpose; name: string; days: number; blurb: string; suits: string; beats: Beat[] }

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    key: "quick-7",
    purpose: "FOLLOW_UP",
    name: "7-day quick follow-up",
    days: 7,
    blurb: "A fast, light plan. A welcome, a call the next day, one nudge, one offer, then it hands the lead to the owner.",
    suits: "Lower-priced items that people decide on quickly.",
    beats: [
      { day: 0, kind: "whatsapp", label: "Welcome" },
      { day: 1, kind: "call", note: "Call to find out what they need and answer questions", dueInHours: 4 },
      { day: 3, kind: "reactive", opened: { note: "They looked at what we sent. Call them now", dueInHours: 2 }, quiet: { label: "Gentle reminder" } },
      { day: 5, kind: "whatsapp", label: "Offer or last reminder" },
      { day: 7, kind: "handover", note: "7-day plan finished without a purchase" },
    ],
  },
  {
    key: "standard-14",
    purpose: "FOLLOW_UP",
    name: "14-day standard follow-up",
    days: 14,
    blurb: "The usual two weeks: welcome, a personal call, a guide, a check on who looked, a question about what is holding them back, a last call.",
    suits: "Most products people compare before buying, like laptops, appliances or courses.",
    beats: [
      { day: 0, kind: "whatsapp", label: "Welcome" },
      { day: 1, kind: "call", note: "Call to find out what they need and answer questions", dueInHours: 4 },
      { day: 3, kind: "whatsapp", label: "Guide or comparison" },
      { day: 5, kind: "reactive", opened: { note: "They looked at what we sent. Call them now", dueInHours: 2 }, quiet: { label: "Gentle reminder" } },
      { day: 8, kind: "whatsapp", label: "What is holding you back?" },
      { day: 11, kind: "call", note: "A last personal call. Ask what would help them decide", dueInHours: 6 },
      { day: 14, kind: "handover", note: "14-day plan finished without a purchase" },
    ],
  },
  {
    key: "considered-30",
    purpose: "FOLLOW_UP",
    name: "30-day considered purchase",
    days: 30,
    blurb: "A patient month with a call every week or so and two checks on who is interested, for big decisions with several people involved.",
    suits: "High-value or business purchases, like bulk orders, property or furniture.",
    beats: [
      { day: 0, kind: "whatsapp", label: "Welcome" },
      { day: 1, kind: "call", note: "Call to understand the need and who decides", dueInHours: 4 },
      { day: 4, kind: "whatsapp", label: "Send the details and options" },
      { day: 7, kind: "reactive", opened: { note: "They looked at what we sent. Call and offer a quotation", dueInHours: 4 }, quiet: { label: "Gentle reminder" } },
      { day: 12, kind: "call", note: "Discuss price, quotation or EMI", dueInHours: 8 },
      { day: 18, kind: "whatsapp", label: "Check in" },
      { day: 24, kind: "reactive", opened: { note: "They are still looking. Call and ask what is left to decide", dueInHours: 4 }, quiet: { label: "Last check-in" } },
      { day: 30, kind: "handover", note: "30-day plan finished without a purchase" },
    ],
  },
  {
    key: "nurture-90",
    purpose: "NURTURE",
    name: "30-60-90 day nurture",
    days: 90,
    blurb: "For people who did not buy yet. Three light, helpful contacts over three months, with a call only if they show interest. Then it ends quietly.",
    suits: "Anyone who said “not now”, or who finished a follow-up plan without buying.",
    beats: [
      { day: 30, kind: "whatsapp", label: "A helpful update" },
      { day: 60, kind: "reactive", opened: { note: "They are still looking. Call and ask how their search is going", dueInHours: 8 }, quiet: { label: "Reminder or offer" } },
      { day: 90, kind: "whatsapp", label: "Still looking? One last check" },
      { day: 90, kind: "finish" },
    ],
  },
  {
    key: "nurture-180",
    purpose: "NURTURE",
    name: "6-month slow nurture",
    days: 180,
    blurb: "A monthly touch for a long decision. A helpful message most months, with a check on who is interested at three and five months.",
    suits: "Big purchases and people who said they will decide months from now.",
    beats: [
      { day: 30, kind: "whatsapp", label: "A helpful update" },
      { day: 60, kind: "whatsapp", label: "New arrivals or news" },
      { day: 90, kind: "reactive", opened: { note: "They are still looking. Call and ask how their search is going", dueInHours: 8 }, quiet: { label: "Reminder or offer" } },
      { day: 120, kind: "whatsapp", label: "A helpful update" },
      { day: 150, kind: "reactive", opened: { note: "They are still looking. Call and ask what they need", dueInHours: 8 }, quiet: { label: "Reminder or offer" } },
      { day: 180, kind: "whatsapp", label: "Still looking? One last check" },
      { day: 180, kind: "finish" },
    ],
  },
  {
    key: "care-180",
    purpose: "AFTER_SALES",
    name: "After-sales care (6 months)",
    days: 180,
    blurb: "Looks after a new customer: a thank-you with their receipt and warranty card, setup tips, a check-in call, a review request, then a few friendly nudges for accessories, friends and a service check.",
    suits: "Products with a warranty or some setup, like laptops, appliances or furniture.",
    beats: [
      { day: 0, kind: "whatsapp", label: "Thank you, with the receipt and warranty card" },
      { day: 3, kind: "whatsapp", label: "Setup tips" },
      { day: 7, kind: "call", note: "Quick check-in call: is everything working? Anything they need help with?", dueInHours: 8 },
      { day: 14, kind: "whatsapp", label: "Ask for a review" },
      { day: 30, kind: "whatsapp", label: "Accessories and tips" },
      { day: 90, kind: "whatsapp", label: "Tell a friend" },
      { day: 180, kind: "whatsapp", label: "Service check and what is new" },
      { day: 180, kind: "finish" },
    ],
  },
  {
    key: "thanks-30",
    purpose: "AFTER_SALES",
    name: "Thank-you and review (30 days)",
    days: 30,
    blurb: "The essentials: a thank-you with the receipt, a check-in a week later, a review request, and a last friendly message.",
    suits: "Simple products with little setup, where you mainly want a review.",
    beats: [
      { day: 0, kind: "whatsapp", label: "Thank you, with the receipt and warranty card" },
      { day: 7, kind: "whatsapp", label: "Is everything fine?" },
      { day: 14, kind: "whatsapp", label: "Ask for a review" },
      { day: 30, kind: "whatsapp", label: "Accessories and tips" },
      { day: 30, kind: "finish" },
    ],
  },
]

export const templatesFor = (purpose: PlanPurpose) => PLAN_TEMPLATES.filter((template) => template.purpose === purpose)
export const planTemplate = (key: string | null | undefined) => PLAN_TEMPLATES.find((template) => template.key === key)

/** Turns a template into the steps of a journey: a trigger, then waits and steps in day order. */
export function buildPlanGraph(template: PlanTemplate): JourneyGraph {
  const nodes: JourneyGraph["nodes"] = []
  const edges: JourneyGraph["edges"] = []
  let counter = 0
  const id = (prefix: string) => `${prefix}${++counter}`
  const add = (type: string, config: Record<string, unknown> = {}) => {
    const node = { id: id("n"), type, position: { x: 0, y: 0 }, config }
    nodes.push(node)
    return node.id
  }
  const connect = (source: string, target: string, sourceHandle: "default" | "yes" | "no" = "default") => edges.push({ id: id("e"), source, target, sourceHandle })

  // `tails` are the open ends that the next step must be connected to. A reactive beat leaves two (Yes and No branch), both joined to the next step.
  const trigger = add("trigger.new_lead", { sourceIds: [] })
  let tails: { node: string; handle: "default" | "yes" | "no" }[] = [{ node: trigger, handle: "default" }]
  let previousDay = 0
  const link = (target: string) => { for (const tail of tails) connect(tail.node, target, tail.handle) }
  const beforeBeat = (day: number) => {
    const gap = day - previousDay
    if (gap > 0) {
      const wait = add("rule.wait", { amount: gap, unit: "days" })
      link(wait)
      tails = [{ node: wait, handle: "default" }]
    }
    previousDay = day
  }

  for (const beat of [...template.beats].sort((a, b) => a.day - b.day)) {
    beforeBeat(beat.day)
    if (beat.kind === "whatsapp") {
      const step = add("action.whatsapp")
      link(step)
      tails = [{ node: step, handle: "default" }]
    } else if (beat.kind === "call") {
      const step = add("action.call_task", { note: beat.note, dueInHours: beat.dueInHours ?? 4 })
      link(step)
      tails = [{ node: step, handle: "default" }]
    } else if (beat.kind === "finish") {
      const end = add("action.end")
      link(end)
      tails = []
    } else if (beat.kind === "handover") {
      const step = add("action.follow_up", { note: beat.note })
      link(step)
      const end = add("action.end")
      connect(step, end)
      tails = []
    } else {
      const check = add("rule.condition", { match: "any", rules: [{ field: "link_opened", op: "true" }, { field: "visited_site", op: "true" }, { field: "replied", op: "true" }] })
      link(check)
      const call = add("action.call_task", { note: beat.opened.note, dueInHours: beat.opened.dueInHours ?? 2 })
      const nudge = add("action.whatsapp")
      connect(check, call, "yes")
      connect(check, nudge, "no")
      tails = [{ node: call, handle: "default" }, { node: nudge, handle: "default" }]
    }
  }
  // A plan that does not end with a hand-over still needs an end.
  if (tails.length) {
    const end = add("action.end")
    link(end)
  }
  return autoLayout({ nodes, edges } as JourneyGraph)
}
