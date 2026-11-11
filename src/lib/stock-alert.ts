/** Nobody is told about the same product twice within this many days. */
export const ALERT_REPEAT_DAYS = 7
/** The most people one press of Send can reach, so a slip of the mouse can never reach everyone. */
export const MAX_SEND_PER_ACTION = 25
export const QUICK_PICKS = [1, 2, 3, 5] as const

export type WaitingState = "ready" | "notified" | "blocked"

export type WaitingPerson = {
  interestId: string
  leadId: string
  name: string
  email: string | null
  /** Their number as +country digits, when it can be read as one. */
  phone: string | null
  /** They can be told on WhatsApp: it is set up for this company, and they agreed to it or wrote to us. */
  whatsapp: boolean
  /** Versions they asked for, in words. */
  wants: string
  askedAt: Date
  state: WaitingState
  /** Why they cannot be emailed, or when they were already told. */
  reason: string | null
  /** They asked for any version and another version is already in stock, so they are not really waiting. */
  couldBuyElsewhere: boolean
}

/** The first N people who can be emailed, in the order they asked. */
export function firstReady(people: WaitingPerson[], count: number): string[] {
  return people.filter((person) => person.state === "ready").slice(0, Math.max(0, count)).map((person) => person.leadId)
}

/** A sensible starting choice: as many people as there are items, counting only those who are truly waiting. */
export function suggestedSelection(people: WaitingPerson[], stock: number): string[] {
  return people.filter((person) => person.state === "ready" && !person.couldBuyElsewhere).slice(0, Math.max(0, Math.min(stock, MAX_SEND_PER_ACTION))).map((person) => person.leadId)
}

/** Splits what was ticked into who can be sent to and who cannot, with the reason. Order is the waiting order. */
export function checkSelection(selected: string[], people: WaitingPerson[]) {
  const wanted = new Set(selected)
  const sendable: WaitingPerson[] = []
  const rejected: { leadId: string; reason: string }[] = []
  for (const person of people) {
    if (!wanted.has(person.leadId)) continue
    wanted.delete(person.leadId)
    if (person.state === "ready") sendable.push(person)
    else rejected.push({ leadId: person.leadId, reason: person.reason ?? "Cannot be emailed" })
  }
  for (const leadId of wanted) rejected.push({ leadId, reason: "Not on the waiting list" })
  return { sendable, rejected }
}

/** Who was already told about this product recently (and when), for the repeat rule. */
export function repeatCutoff(now: Date) {
  return new Date(now.getTime() - ALERT_REPEAT_DAYS * 24 * 3600_000)
}
