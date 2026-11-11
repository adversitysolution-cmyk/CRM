/**
 * The fair-sharing rule for new leads, with no database in it so it can be tested on its own.
 * Fewest open leads goes first; a tie goes to whoever was given a lead longest ago.
 */

export type Candidate = { userId: string; name: string; openLeads: number; lastAssignedAt: number }

export function rankCandidates(candidates: Candidate[]): Candidate[] {
  return [...candidates].sort((a, b) => a.openLeads - b.openLeads || a.lastAssignedAt - b.lastAssignedAt || a.userId.localeCompare(b.userId))
}

/** Picks the next person and counts the lead against them, so a batch of leads is shared out instead of all going to one person. */
export function takeNext(candidates: Candidate[], exclude: readonly string[] = [], now = Date.now()): Candidate | null {
  const pool = candidates.filter((candidate) => !exclude.includes(candidate.userId))
  const [first] = rankCandidates(pool)
  if (!first) return null
  first.openLeads += 1
  first.lastAssignedAt = now
  return first
}
