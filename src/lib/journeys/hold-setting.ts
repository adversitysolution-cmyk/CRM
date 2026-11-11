/** A journey keeps going when a person calls only if its owner switched this off. On is the default. Pure, so screens and the engine read it the same way. */
export function holdsOnContact(settings: unknown): boolean {
  return !(typeof settings === "object" && settings !== null && (settings as { holdOnHumanContact?: unknown }).holdOnHumanContact === false)
}
