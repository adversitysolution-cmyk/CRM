/** WhatsApp ids are phone numbers without the leading plus. */
export function toWaId(e164: string): string {
  return e164.replace(/^\+/, "")
}

export function fromWaId(waId: string): string {
  return waId.startsWith("+") ? waId : `+${waId}`
}

const E164 = /^\+[1-9]\d{6,14}$/
export function isE164(value: string): boolean {
  return E164.test(value)
}
