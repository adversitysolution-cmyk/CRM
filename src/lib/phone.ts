import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max"

/** The country a bare local number (no +code) is read as, taken from the company's time zone. */
const COUNTRY_BY_ZONE: Record<string, CountryCode> = {
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Dubai": "AE",
  "Asia/Singapore": "SG",
  "Asia/Karachi": "PK",
  "Asia/Dhaka": "BD",
  "Asia/Colombo": "LK",
  "Asia/Kathmandu": "NP",
  "Europe/London": "GB",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Toronto": "CA",
}

export function countryForTimeZone(timeZone: string): CountryCode | undefined {
  return COUNTRY_BY_ZONE[timeZone]
}

export type PhoneCheck = { ok: true; e164: string } | { ok: false; message: string }

/**
 * Checks a phone number against the real numbering plan of its country, not just its length, and returns it in
 * international form (+919876543210) so the same person is always stored the same way.
 */
export function checkPhone(input: string, defaultCountry?: CountryCode): PhoneCheck {
  const text = input.trim()
  if (!text) return { ok: false, message: "Enter a phone number" }
  const international = text.startsWith("+") || text.startsWith("00")
  if (!international && !defaultCountry) return { ok: false, message: "Start the number with the country code, like +91" }
  const parsed = parsePhoneNumberFromString(text.startsWith("00") ? `+${text.slice(2)}` : text, defaultCountry)
  if (!parsed || !parsed.isValid()) {
    return {
      ok: false,
      message: defaultCountry === "IN" && !international
        ? "Enter a valid 10-digit mobile number, like 98765 43210"
        : "This phone number does not look right. Check the digits and the country code",
    }
  }
  return { ok: true, e164: parsed.number }
}

/**
 * Every way the same number might already be stored (older leads kept whatever the form gave them), so a repeat
 * is found whether it was saved as +919876543210, 919876543210, 9876543210 or 09876543210.
 */
export function phoneLookupForms(e164: string): string[] {
  const parsed = parsePhoneNumberFromString(e164)
  if (!parsed) return [e164]
  const national = String(parsed.nationalNumber)
  return [...new Set([e164, e164.slice(1), national, `0${national}`, `${parsed.countryCallingCode}${national}`])]
}
