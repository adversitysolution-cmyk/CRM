/** Masks all but the last 2 digits of a phone number, e.g. "+91••••••90". Telecallers never see the raw number — only the Call button dials it, via whatever telephony provider is connected. */
export function maskPhone(phone: string): string {
  const digitsOnly = phone.replace(/\D/g, "")
  if (digitsOnly.length <= 2) return "••••"
  const visible = digitsOnly.slice(-2)
  const prefix = phone.trim().startsWith("+") ? "+" : ""
  return `${prefix}${"•".repeat(Math.max(4, digitsOnly.length - 2))}${visible}`
}
