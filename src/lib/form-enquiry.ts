import type { LeadFormField } from "@/lib/lead-form-definition"
import type { FinderField, FinderQuestion } from "@/lib/product-finder"

const CONTACT_KEYS = new Set(["email", "name", "phone", "consent", "privacyAccepted", "privacyNoticeUrl"])
export const SOMETHING_ELSE = "Something else"

/**
 * Turns one submission of a form that goes to the Interested list into what the stock check needs. An answer to a question whose
 * label is the same as one of the product type's options or details (RAM, Chip…) is used to find matching products; every other
 * answer is kept as words. Whether they agreed to be emailed comes from the form's own "consent" tick.
 */
export function buildFormEnquiry(definitionFields: Pick<LeadFormField, "key" | "label" | "type">[], answers: Record<string, string | boolean>, catalogueFields: FinderField[]) {
  const byLabel = new Map(catalogueFields.map((field) => [field.label.trim().toLowerCase(), field]))
  const selections: Record<string, string> = {}
  const other: string[] = []
  for (const field of definitionFields) {
    if (CONTACT_KEYS.has(field.key)) continue
    const value = answers[field.key]
    if (value === undefined || value === "" || value === false) continue
    const text = value === true ? "Yes" : String(value)
    const match = field.type !== "CHECKBOX" ? byLabel.get(field.label.trim().toLowerCase()) : undefined
    if (match) selections[match.key] = text
    else other.push(`${field.label}: ${text}`)
  }
  return { selections, other: other.join("; ").slice(0, 300), consent: answers.consent === true }
}

/**
 * Starting questions for a form, taken from a product type: one dropdown for each option or detail that has answers in the catalogue.
 * The answers become the choices, with "Something else" added so a customer can say what is not listed. They can all be edited afterwards.
 */
export function fieldsFromQuestions(questions: FinderQuestion[], makeId: () => string, existingLabels: string[]): LeadFormField[] {
  const taken = new Set(existingLabels.map((label) => label.trim().toLowerCase()))
  const out: LeadFormField[] = []
  for (const question of questions) {
    if (taken.has(question.label.trim().toLowerCase())) continue
    const id = `field_${makeId()}`
    const options = [...question.values.slice(0, 19), SOMETHING_ELSE]
    out.push({ id, key: `custom_${id.slice(6, 18).replaceAll("-", "")}`, type: "SELECT", label: question.label, placeholder: "", required: false, options })
  }
  return out
}
