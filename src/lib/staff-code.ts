/** The short code in a salesperson's walk-in link, and the "Staff ID" a customer may type. Pure, so the rules are testable. */

/** Upper-case letters and digits only, 3 to 12 long. Anything else is not a code. Typing "pri-ya 07" and "PRIYA07" mean the same person. */
export function normalizeStaffRef(input: unknown): string | null {
  if (typeof input !== "string") return null
  const cleaned = input.trim().toUpperCase().replace(/[\s-]/g, "")
  return /^[A-Z0-9]{3,12}$/.test(cleaned) ? cleaned : null
}

/** A readable code from a first name plus two digits, such as PRIYA07, that is not in `taken`. */
export function makeStaffCode(name: string | null | undefined, taken: Set<string>): string {
  const base = (name ?? "").trim().split(/\s+/)[0]?.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6) || "STAFF"
  const stem = base.length >= 3 ? base : `${base}STF`.slice(0, 4)
  for (let n = 1; n < 100; n++) {
    const code = `${stem}${String(n).padStart(2, "0")}`
    if (!taken.has(code)) return code
  }
  // Ninety-nine people with the same first name: fall back to a longer number.
  for (let n = 100; n < 10_000; n++) {
    const code = `${stem.slice(0, 5)}${n}`
    if (!taken.has(code)) return code
  }
  return `${stem}${Date.now().toString(36).toUpperCase().slice(-4)}`
}
