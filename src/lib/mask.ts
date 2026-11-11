/** Masks all but the last 2 digits of a phone number, e.g. "+91••••••90". Telecallers never see the raw number — only the Call button dials it, via whatever telephony provider is connected. */
export function maskPhone(phone: string): string {
  const digitsOnly = phone.replace(/\D/g, "")
  if (digitsOnly.length <= 2) return "••••"
  const visible = digitsOnly.slice(-2)
  const prefix = phone.trim().startsWith("+") ? "+" : ""
  return `${prefix}${"•".repeat(Math.max(4, digitsOnly.length - 2))}${visible}`
}

/** "vinay.pm@fewdot.com" -> "v•••••@fewdot.com". Telecallers and team members never see the full address. */
export function maskEmail(email: string): string {
  const [local, domain] = email.trim().split("@")
  if (!domain) return "••••"
  return `${local.slice(0, 1)}${"•".repeat(Math.min(6, Math.max(3, local.length - 1)))}@${domain}`
}

const EMAIL_LIKE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_LIKE = /^\+?[0-9\s().-]{7,25}$/

/** Hides an email or phone found in free-form lead data (form answers, imported columns), keeping everything else readable. */
export function maskContactValue(value: unknown): string {
  const text = String(value)
  if (EMAIL_LIKE.test(text.trim())) return maskEmail(text)
  if (PHONE_LIKE.test(text.trim()) && text.replace(/\D/g, "").length >= 7) return maskPhone(text)
  return text
}
