/** Pure checks on what an owner pastes when connecting a WhatsApp number. Anything that cannot be right is refused before Meta is asked. */

export function cleanId(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const id = raw.replace(/\s+/g, "")
  return /^\d{8,25}$/.test(id) ? id : null
}

/** A copied token often carries a "Bearer " prefix, quotes or a trailing newline. Those are removed; anything else odd is refused. */
export function cleanToken(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const token = raw.trim().replace(/^bearer\s+/i, "").replace(/^["']|["']$/g, "").replace(/\s+/g, "")
  return /^[A-Za-z0-9_\-|.]{30,700}$/.test(token) ? token : null
}

/** A Meta app secret is 32 hex characters. Optional: empty means the number is connected through LeadHub's own app. */
export function cleanSecret(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null) return null
  if (typeof raw !== "string") return undefined
  const secret = raw.trim()
  if (!secret) return null
  return /^[a-f0-9]{32}$/i.test(secret) ? secret.toLowerCase() : undefined
}

export const REQUIRED_SCOPES = ["whatsapp_business_messaging", "whatsapp_business_management"] as const

export function missingScopes(scopes: string[]): string[] {
  return REQUIRED_SCOPES.filter((scope) => !scopes.includes(scope))
}

export function describeExpiry(expiresAt: number | null | undefined, now = Date.now()): string | null {
  if (!expiresAt) return null
  const days = Math.ceil((expiresAt * 1000 - now) / 86_400_000)
  if (days <= 0) return "This token has already expired. Create a new one."
  return days <= 60 ? `This token expires in ${days} day${days === 1 ? "" : "s"}. Create a token that never expires, or sending will stop on that date.` : null
}

export type FieldProblem = { field: "wabaId" | "phoneNumberId" | "token" | "appSecret"; message: string }

export function checkFields(input: { wabaId: unknown; phoneNumberId: unknown; token: unknown; appSecret: unknown }): { ok: true; value: { wabaId: string; phoneNumberId: string; token: string; appSecret: string | null } } | { ok: false; problem: FieldProblem } {
  const wabaId = cleanId(input.wabaId)
  if (!wabaId) return { ok: false, problem: { field: "wabaId", message: "The WhatsApp Business Account ID is a number of 8 or more digits. Copy it from WhatsApp Manager." } }
  const phoneNumberId = cleanId(input.phoneNumberId)
  if (!phoneNumberId) return { ok: false, problem: { field: "phoneNumberId", message: "The phone number ID is a long number, not the phone number itself. Copy it from WhatsApp Manager." } }
  const token = cleanToken(input.token)
  if (!token) return { ok: false, problem: { field: "token", message: "That does not look like an access token. Paste the whole token you generated for the system user." } }
  const appSecret = cleanSecret(input.appSecret)
  if (appSecret === undefined) return { ok: false, problem: { field: "appSecret", message: "The app secret is 32 letters and numbers. Copy it from your Meta app, under Settings and Basic." } }
  return { ok: true, value: { wabaId, phoneNumberId, token, appSecret } }
}
