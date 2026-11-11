/**
 * Which of a company's WhatsApp numbers should send a message. Pure, so the rules can be tested without a database.
 *
 * Campaign number: campaigns and marketing steps in follow-up plans. Support number: people talking to leads one to one.
 * A reply always leaves from the number the customer last wrote to, so the chat stays in one place on their phone.
 * A backup number is only used when nothing else is available.
 */
export type NumberRole = "CAMPAIGNS" | "SUPPORT" | "BOTH" | "BACKUP"
export type Purpose = "CAMPAIGN" | "SUPPORT"

export type RoutableNumber = { id: string; role: NumberRole; status: string; checkOk: boolean | null; connectedAt: Date; /** The team member this number belongs to. Empty means shared. */ assignedToId?: string | null }

export const ROLE_LABEL: Record<NumberRole, string> = { CAMPAIGNS: "Campaigns", SUPPORT: "Support", BOTH: "Campaigns and support", BACKUP: "Backup" }
export const ROLE_HELP: Record<NumberRole, string> = {
  CAMPAIGNS: "Sends campaigns and the marketing messages in follow-up plans. Replies are passed to your support people.",
  SUPPORT: "Used by your team to talk to leads one to one, and for the service messages in follow-up plans.",
  BOTH: "Does everything. Right for a single number.",
  BACKUP: "Kept ready. It is used only when no other number can send.",
}

/** A number that can send right now: connected, and Meta has not said the connection is broken. */
export function canSend(number: Pick<RoutableNumber, "status" | "checkOk">): boolean {
  return number.status === "CONNECTED" && number.checkOk !== false
}

const byAge = (a: RoutableNumber, b: RoutableNumber) => a.connectedAt.getTime() - b.connectedAt.getTime()

export type Choice = { number: RoutableNumber; reason: "last_chat" | "assigned" | "role" | "shared" | "backup" }

/**
 * Picks the number for a message. `lastWroteTo` is the number the customer most recently wrote to, if any, and `forUser` is the person who
 * owns the lead. Order for chats: the number the customer last wrote to (so the chat stays in one place), then the owner's own number, then
 * a shared number with the right role. A number that belongs to one person is never used for campaigns or for somebody else's leads while a
 * shared number can do the job. Returns null when no number can send.
 */
export function chooseNumber(numbers: RoutableNumber[], purpose: Purpose, lastWroteTo?: string | null, forUser?: string | null): Choice | null {
  const usable = numbers.filter(canSend).sort(byAge)
  if (purpose === "SUPPORT") {
    const same = lastWroteTo ? usable.find((number) => number.id === lastWroteTo) : undefined
    if (same) return { number: same, reason: "last_chat" }
    const own = forUser ? usable.find((number) => number.assignedToId === forUser) : undefined
    if (own) return { number: own, reason: "assigned" }
  }
  // Numbers that belong to a person are kept out of the shared pool: campaigns never use them, and neither do chats with somebody else's leads unless nothing else can.
  const shared = usable.filter((number) => !number.assignedToId)
  const personal = purpose === "SUPPORT" ? usable.filter((number) => number.assignedToId) : []
  const wanted: NumberRole = purpose === "CAMPAIGN" ? "CAMPAIGNS" : "SUPPORT"
  for (const pool of [shared, personal]) {
    const dedicated = pool.find((number) => number.role === wanted)
    if (dedicated) return { number: dedicated, reason: "role" }
    const both = pool.find((number) => number.role === "BOTH")
    if (both) return { number: both, reason: "shared" }
  }
  const backup = shared.find((number) => number.role === "BACKUP")
  return backup ? { number: backup, reason: "backup" } : null
}

/** What is wrong with the way the numbers are set up, in words an owner can act on. Empty when it is fine. */
export function roleProblems(numbers: Pick<RoutableNumber, "role" | "status" | "checkOk" | "assignedToId">[]): string[] {
  const live = numbers.filter(canSend)
  const sharedLive = live.filter((number) => !number.assignedToId)
  const problems: string[] = []
  if (numbers.length === 0) return problems
  const has = (purpose: Purpose) => (purpose === "CAMPAIGN" ? sharedLive : live).some((number) => number.role === "BOTH" || number.role === (purpose === "CAMPAIGN" ? "CAMPAIGNS" : "SUPPORT"))
  const backup = sharedLive.some((number) => number.role === "BACKUP")
  if (!has("CAMPAIGN")) problems.push(backup ? "No number is set for campaigns, so the backup number would send them." : "No number can send campaigns. Give a connected number the Campaigns or Both role.")
  if (!has("SUPPORT")) problems.push(backup ? "No number is set for support, so the backup number would carry your team's chats." : "No number can carry your team's chats. Give a connected number the Support or Both role.")
  return problems
}
