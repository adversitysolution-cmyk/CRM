/**
 * Whether a WhatsApp number is ready to be used, from what Meta says about it. Pure, so the settings page, the campaign start gate
 * and the setup checklist all judge a number the same way. Nothing here is guessed: a fact Meta did not give is "unknown", never a pass.
 */

export type NumberFacts = {
  /** The stored connection works: Meta answered the last check with this token. */
  connectionOk: boolean
  checkedAt: Date | null
  /** Meta's phone number status: CONNECTED, PENDING, MIGRATED, FLAGGED, RESTRICTED, ... */
  phoneStatus: string | null
  /** VERIFIED, NOT_VERIFIED or EXPIRED. */
  codeVerification: string | null
  /** APPROVED, AVAILABLE_WITHOUT_REVIEW, PENDING_REVIEW, DECLINED, EXPIRED, NONE. */
  nameStatus: string | null
  /** The WhatsApp Business Account's review: APPROVED, PENDING, REJECTED. */
  accountReview: string | null
  /** The business behind the account: verified, pending, not_verified, ... */
  businessVerification: string | null
  /** Whether Meta sends this account's messages to our webhook. Null when it could not be checked. */
  subscribed: boolean | null
  qualityRating: string | null
  /** Meta's daily limit tier: TIER_50, TIER_250, TIER_1K, TIER_2K, TIER_10K, TIER_100K, TIER_UNLIMITED. */
  tier: string | null
}

export type CheckState = "ok" | "warn" | "blocked" | "unknown"
export type ReadinessCheck = { key: string; label: string; state: CheckState; detail: string }
export type Readiness = { checks: ReadinessCheck[]; ready: boolean; level: "ready" | "attention" | "blocked" | "unchecked"; dailyLimit: number | null; dailyLimitText: string }

const TIER_LIMIT: Record<string, number> = { TIER_50: 50, TIER_250: 250, TIER_1K: 1_000, TIER_2K: 2_000, TIER_10K: 10_000, TIER_100K: 100_000, TIER_UNLIMITED: Number.POSITIVE_INFINITY }

export function dailyLimitOf(tier: string | null | undefined): number | null {
  if (!tier) return null
  return tier in TIER_LIMIT ? TIER_LIMIT[tier] : null
}

export function describeLimit(tier: string | null | undefined): string {
  const limit = dailyLimitOf(tier)
  if (limit === null) return "Not reported by Meta yet"
  if (!Number.isFinite(limit)) return "No daily limit"
  return `${limit.toLocaleString("en-IN")} people a day`
}

const upper = (value: string | null) => (value ?? "").toUpperCase()

export function assessNumber(facts: NumberFacts): Readiness {
  if (!facts.checkedAt) {
    return { checks: [], ready: false, level: "unchecked", dailyLimit: dailyLimitOf(facts.tier), dailyLimitText: describeLimit(facts.tier) }
  }
  const checks: ReadinessCheck[] = []
  const add = (key: string, label: string, state: CheckState, detail: string) => checks.push({ key, label, state, detail })

  add("connection", "Connection to Meta", facts.connectionOk ? "ok" : "blocked", facts.connectionOk ? "Meta accepts the stored token." : "Meta rejected the stored token. Update it to continue.")

  const phone = upper(facts.phoneStatus)
  add("registered", "Number registered", !phone ? "unknown" : phone === "CONNECTED" ? "ok" : phone === "PENDING" ? "blocked" : "warn",
    !phone ? "Meta did not say." : phone === "CONNECTED" ? "The number is registered and connected." : phone === "PENDING" ? "Registration is not finished. Complete it in WhatsApp Manager." : `Meta shows the number as ${phone.toLowerCase().replace(/_/g, " ")}.`)

  const code = upper(facts.codeVerification)
  add("code", "Number verified by code", !code ? "unknown" : code === "VERIFIED" ? "ok" : "blocked", !code ? "Meta did not say." : code === "VERIFIED" ? "The code Meta sent was confirmed." : "The number is not verified. Request and enter the code in WhatsApp Manager.")

  const name = upper(facts.nameStatus)
  const nameOk = name === "APPROVED" || name === "AVAILABLE_WITHOUT_REVIEW"
  add("name", "Display name approved", !name || name === "NONE" ? "unknown" : nameOk ? "ok" : name === "PENDING_REVIEW" ? "warn" : "blocked",
    !name || name === "NONE" ? "Meta did not say." : nameOk ? "Customers see your business name." : name === "PENDING_REVIEW" ? "Meta is reviewing the name, usually 1 to 2 days. Limits stay low until it is approved." : "Meta did not approve the display name. Change it in WhatsApp Manager so it matches your business and website.")

  const review = upper(facts.accountReview)
  add("account", "WhatsApp account approved", !review ? "unknown" : review === "APPROVED" ? "ok" : review === "PENDING" ? "warn" : "blocked", !review ? "Meta did not say." : review === "APPROVED" ? "Meta has approved the account." : review === "PENDING" ? "Meta is still reviewing the account." : "Meta rejected the account. Open WhatsApp Manager for the reason.")

  const business = (facts.businessVerification ?? "").toLowerCase()
  add("business", "Business verified", !business ? "unknown" : business === "verified" ? "ok" : "warn", !business ? "Meta did not say. Check Security Center in your Meta business account." : business === "verified" ? "Your business is verified, so daily limits can grow." : `Not verified yet (${business.replace(/_/g, " ")}). Until it is, your daily limit stays low.`)

  add("webhook", "Replies reach LeadHub", facts.subscribed === null ? "unknown" : facts.subscribed ? "ok" : "warn", facts.subscribed === null ? "Could not check." : facts.subscribed ? "Meta sends this account's messages to LeadHub." : "Meta is not sending this account's messages to LeadHub. Set the webhook in your Meta app and subscribe the account.")

  const quality = upper(facts.qualityRating)
  add("quality", "Quality rating", !quality ? "unknown" : quality === "GREEN" ? "ok" : quality === "YELLOW" ? "warn" : "blocked", !quality ? "Not reported yet. It appears after you send messages." : quality === "GREEN" ? "High quality: customers are not complaining." : quality === "YELLOW" ? "Medium quality. Send fewer offers and only to people who agreed." : "Low quality. Offers should stop until it recovers.")

  const limit = dailyLimitOf(facts.tier)
  add("limit", "Daily sending limit", limit === null ? "unknown" : "ok", limit === null ? "Meta has not reported a limit yet." : `${describeLimit(facts.tier)}. It grows automatically as your quality stays good.`)

  add("payment", "Payment method", "unknown", "LeadHub cannot see this. Make sure a card is added in WhatsApp Manager, or messages will not send.")

  // Ready to send means nothing that stops a message is wrong. A warning (a name still in review) does not stop sending, but low limits apply.
  const stoppers = ["connection", "registered", "code", "name", "account"]
  const ready = checks.filter((check) => stoppers.includes(check.key)).every((check) => check.state !== "blocked")
  const level = !ready ? "blocked" : checks.some((check) => check.state === "warn" || (check.state === "blocked")) ? "attention" : "ready"
  return { checks, ready, level, dailyLimit: limit, dailyLimitText: describeLimit(facts.tier) }
}

/**
 * Whether a number may start a campaign. A number Meta has not been asked about yet, or one with a stopper (token rejected, not registered,
 * name or account refused), is turned away with the reason, instead of failing halfway through the send. Warnings do not stop it.
 */
export function launchCheck(readiness: Readiness, isTest: boolean): { ok: true } | { ok: false; message: string } {
  if (isTest) return { ok: true }
  if (readiness.level === "unchecked") return { ok: false, message: "LeadHub has not checked this number with Meta yet. Open WhatsApp settings and choose Refresh from Meta first." }
  if (readiness.level === "blocked") {
    const first = readiness.checks.find((check) => check.state === "blocked")
    return { ok: false, message: `This number is not ready to send campaigns. ${first ? `${first.label}: ${first.detail}` : "Check it in WhatsApp settings."}` }
  }
  return { ok: true }
}
