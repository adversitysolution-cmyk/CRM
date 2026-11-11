/**
 * Decides whether a recorded click is real engagement. Pure so it is easy to
 * test and shared by the runner and the click endpoint.
 *
 * Mail-security scanners often "click" every link within seconds of delivery;
 * a click that arrives that fast after sending is ignored, and in "main" mode
 * only the chosen link counts at all. The unsubscribe link is never routed
 * through click tracking, so it can't count.
 */
export const MIN_HUMAN_CLICK_MS = 10_000

export function isEngagementClick(params: {
  clickMode: "main" | "any"
  trackedUrl: string | null
  clickedUrl: string | null
  sentAt: Date | null
  clickedAt: Date
}): boolean {
  if (!params.sentAt) return false
  if (params.clickedAt.getTime() - params.sentAt.getTime() < MIN_HUMAN_CLICK_MS) return false
  if (params.clickMode === "any") return !!params.clickedUrl
  return !!params.trackedUrl && params.clickedUrl === params.trackedUrl
}
