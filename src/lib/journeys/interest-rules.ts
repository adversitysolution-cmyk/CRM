/**
 * "How interested is this lead?" Pure and client-safe, so the lead screens, the call list and the journey engine agree.
 * Only automation sets this, and only ever upwards: a journey can make a lead Very interested, never quietly cool it down.
 */
export type InterestLevel = "INTERESTED" | "VERY_INTERESTED"

export const INTEREST_LABEL: Record<InterestLevel, string> = { VERY_INTERESTED: "Very interested", INTERESTED: "Interested" }

export const isInterestLevel = (value: unknown): value is InterestLevel => value === "INTERESTED" || value === "VERY_INTERESTED"

export const interestRank = (level: InterestLevel | null | undefined): number => (level === "VERY_INTERESTED" ? 2 : level === "INTERESTED" ? 1 : 0)

/** The level a lead should hold after a journey step marks it: never lower than it already is. */
export function raisedInterest(current: InterestLevel | null | undefined, incoming: InterestLevel): InterestLevel {
  return interestRank(incoming) >= interestRank(current) ? incoming : (current as InterestLevel)
}

/** True when the step should rewrite the stored reason: it either raises the level or refreshes the same one with newer numbers. */
export function replacesReason(current: InterestLevel | null | undefined, incoming: InterestLevel): boolean {
  return interestRank(incoming) >= interestRank(current)
}

export type ClickSummary = { count: number; lastAt: Date | null; topUrl: string | null; topCount: number }

export function summariseClicks(clicks: { url: string; at: Date }[]): ClickSummary {
  const perUrl = new Map<string, number>()
  let lastAt: Date | null = null
  for (const click of clicks) {
    perUrl.set(click.url, (perUrl.get(click.url) ?? 0) + 1)
    if (!lastAt || click.at > lastAt) lastAt = click.at
  }
  let topUrl: string | null = null, topCount = 0
  for (const [url, count] of perUrl) if (count > topCount) { topUrl = url; topCount = count }
  return { count: clicks.length, lastAt, topUrl, topCount }
}

/** A short, readable name for a link: "shop.example.com/offer". */
export function linkLabel(url: string): string {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "")
    return `${parsed.hostname.replace(/^www\./, "")}${path}`.slice(0, 60)
  } catch {
    return url.slice(0, 60)
  }
}

/** The sentence shown on the lead: how we know they are interested. */
export function interestReason(input: { journeyName: string; summary: ClickSummary; note?: string }): string {
  const { summary } = input
  const times = `${summary.count} time${summary.count === 1 ? "" : "s"}`
  const head = summary.count > 0 ? `Clicked links in “${input.journeyName}” ${times}` : `Marked by the journey “${input.journeyName}”`
  const top = summary.topUrl && summary.count > 1 && summary.topCount > 1 ? `, most on ${linkLabel(summary.topUrl)} (${summary.topCount}×)` : summary.topUrl && summary.count === 1 ? `, on ${linkLabel(summary.topUrl)}` : ""
  const note = input.note?.trim() ? `. ${input.note.trim()}` : ""
  return `${head}${top}${note}`.slice(0, 500)
}
