/**
 * WhatsApp message templates: the shape we store, the rules Meta checks before approving one, and how a template
 * becomes the request Meta expects (to create it) and the one it expects (to send it). Pure code, no database.
 */

export const TEMPLATE_LIMITS = { name: 512, body: 1024, header: 60, footer: 60, buttonText: 25, quickReplies: 3, exampleValue: 100 } as const

export const TEMPLATE_LANGUAGES = [
  { code: "en_US", label: "English (US)" },
  { code: "en", label: "English" },
  { code: "en_GB", label: "English (UK)" },
  { code: "hi", label: "Hindi" },
  { code: "kn", label: "Kannada" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "ml", label: "Malayalam" },
  { code: "mr", label: "Marathi" },
  { code: "gu", label: "Gujarati" },
  { code: "bn", label: "Bengali" },
  { code: "pa", label: "Punjabi" },
  { code: "ur", label: "Urdu" },
] as const

export type TemplateCategory = "MARKETING" | "UTILITY" | "AUTHENTICATION"
export const CATEGORY_HELP: Record<TemplateCategory, { label: string; hint: string }> = {
  UTILITY: { label: "Utility", hint: "About something they asked for or bought: an order, a booking, a stock alert they requested. Cheapest." },
  MARKETING: { label: "Marketing", hint: "Offers, announcements, anything promotional. Costs the most, and people can opt out." },
  AUTHENTICATION: { label: "Authentication", hint: "One-time codes only." },
}

export type VariableSource = "FIRST_NAME" | "COMPANY" | "NONE"
export type TemplateVariable = { index: number; label: string; example: string; source: VariableSource }
export type TemplateButton =
  | { type: "QUICK_REPLY"; text: string }
  | { type: "URL"; text: string; url: string }
  | { type: "PHONE_NUMBER"; text: string; phone: string }
export type TemplateContent = {
  header: string | null
  body: string
  variables: TemplateVariable[]
  footer: string | null
  buttons: TemplateButton[]
  /** Set when the template uses something LeadHub cannot send yet (a picture heading, a carousel, a button with a blank). It is then kept out of the lists used for sending. */
  unsupported?: string | null
}
export type TemplateDraft = { name: string; language: string; category: TemplateCategory; content: TemplateContent }

const VARIABLE = /\{\{\s*(\d+)\s*\}\}/g

/** The numbers of the {{n}} placeholders used in a text, in order of first use. */
export function variableIndexes(text: string): number[] {
  const seen: number[] = []
  for (const match of text.matchAll(VARIABLE)) {
    const n = Number(match[1])
    if (!seen.includes(n)) seen.push(n)
  }
  return seen
}

/** A name Meta accepts, made from a human title: lowercase letters, numbers and underscores. */
export function templateNameFromTitle(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\x00-\x7f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
  return base.slice(0, 60)
}

const NAME = /^[a-z0-9_]{1,512}$/
const E164 = /^\+[1-9]\d{6,14}$/

export type TemplateIssue = { field: string; message: string }

/** Everything we can check before asking Meta. Meta has more rules of its own and explains a rejection afterwards. */
export function validateTemplateDraft(draft: TemplateDraft): TemplateIssue[] {
  const issues: TemplateIssue[] = []
  const { name, content, category } = draft
  const add = (field: string, message: string) => issues.push({ field, message })

  if (!NAME.test(name)) add("name", "Use only lowercase letters, numbers and underscores, with no spaces.")
  if (!TEMPLATE_LANGUAGES.some((language) => language.code === draft.language)) add("language", "Choose a language from the list.")

  const body = content.body
  if (!body.trim()) add("body", "Write the message.")
  if (body.length > TEMPLATE_LIMITS.body) add("body", `The message can be at most ${TEMPLATE_LIMITS.body} characters.`)
  if (/\n{3,}/.test(body)) add("body", "Use at most one blank line in a row.")
  if (/ {5,}/.test(body) || /\t/.test(body)) add("body", "Remove tabs and long runs of spaces.")

  const used = variableIndexes(body)
  const sorted = [...used].sort((a, b) => a - b)
  if (sorted.some((n, position) => n !== position + 1)) add("body", "Number the blanks {{1}}, {{2}}, {{3}} in order, with none missing.")
  if (used.length > 0) {
    const trimmed = body.trim()
    if (/^\{\{\s*\d+\s*\}\}/.test(trimmed)) add("body", "The message cannot start with a blank to fill in. Put a few words before it.")
    if (/\{\{\s*\d+\s*\}\}$/.test(trimmed)) add("body", "The message cannot end with a blank to fill in. Add a few words after it.")
    if (/\{\{\s*\d+\s*\}\}\s*\{\{\s*\d+\s*\}\}/.test(body)) add("body", "Two blanks cannot sit side by side. Put a word between them.")
  }
  for (const n of used) {
    const variable = content.variables.find((item) => item.index === n)
    if (!variable) add("variables", `Give an example for {{${n}}}.`)
    else if (!variable.example.trim()) add("variables", `Give an example for {{${n}}}. Meta needs one to review the template.`)
    else if (variable.example.length > TEMPLATE_LIMITS.exampleValue || /[\n\t]/.test(variable.example)) add("variables", `The example for {{${n}}} must be one short line.`)
  }
  if (category === "AUTHENTICATION") add("category", "Authentication templates (one-time codes) are not supported here yet.")

  if (content.header !== null) {
    if (!content.header.trim()) add("header", "Write the heading or remove it.")
    if (content.header.length > TEMPLATE_LIMITS.header) add("header", `The heading can be at most ${TEMPLATE_LIMITS.header} characters.`)
    if (/\n/.test(content.header)) add("header", "The heading must be one line.")
    if (variableIndexes(content.header).length > 0) add("header", "The heading cannot contain blanks to fill in.")
  }
  if (content.footer !== null) {
    if (!content.footer.trim()) add("footer", "Write the footer or remove it.")
    if (content.footer.length > TEMPLATE_LIMITS.footer) add("footer", `The footer can be at most ${TEMPLATE_LIMITS.footer} characters.`)
    if (variableIndexes(content.footer).length > 0) add("footer", "The footer cannot contain blanks to fill in.")
  }

  const quick = content.buttons.filter((button) => button.type === "QUICK_REPLY")
  const urls = content.buttons.filter((button) => button.type === "URL")
  const phones = content.buttons.filter((button) => button.type === "PHONE_NUMBER")
  if (quick.length > TEMPLATE_LIMITS.quickReplies) add("buttons", `At most ${TEMPLATE_LIMITS.quickReplies} quick-reply buttons.`)
  if (urls.length > 1) add("buttons", "At most one website button.")
  if (phones.length > 1) add("buttons", "At most one call button.")
  const texts = new Set<string>()
  for (const button of content.buttons) {
    const text = button.text.trim()
    if (!text) add("buttons", "Every button needs text.")
    if (text.length > TEMPLATE_LIMITS.buttonText) add("buttons", `Button text can be at most ${TEMPLATE_LIMITS.buttonText} characters.`)
    if (texts.has(text.toLowerCase())) add("buttons", "Two buttons cannot have the same text.")
    texts.add(text.toLowerCase())
    if (button.type === "URL" && !/^https:\/\/[^\s{}]+\.[^\s{}]+$/i.test(button.url.trim())) add("buttons", "A website button needs a full address starting with https://")
    if (button.type === "PHONE_NUMBER" && !E164.test(button.phone.trim())) add("buttons", "A call button needs a phone number with its country code, like +919876543210.")
  }
  return issues
}

/** The request body Meta wants to create a template. */
export function toMetaTemplate(draft: TemplateDraft) {
  const { content } = draft
  const used = variableIndexes(content.body).sort((a, b) => a - b)
  const components: Record<string, unknown>[] = []
  if (content.header) components.push({ type: "HEADER", format: "TEXT", text: content.header.trim() })
  components.push({
    type: "BODY",
    text: content.body.trim(),
    ...(used.length ? { example: { body_text: [used.map((n) => content.variables.find((item) => item.index === n)?.example.trim() ?? "")] } } : {}),
  })
  if (content.footer) components.push({ type: "FOOTER", text: content.footer.trim() })
  if (content.buttons.length) {
    // Meta wants call-to-action buttons first and quick replies together after them.
    const order = { URL: 0, PHONE_NUMBER: 1, QUICK_REPLY: 2 } as const
    const buttons = [...content.buttons].sort((a, b) => order[a.type] - order[b.type]).map((button) =>
      button.type === "QUICK_REPLY" ? { type: "QUICK_REPLY", text: button.text.trim() }
      : button.type === "URL" ? { type: "URL", text: button.text.trim(), url: button.url.trim() }
      : { type: "PHONE_NUMBER", text: button.text.trim(), phone_number: button.phone.trim() },
    )
    components.push({ type: "BUTTONS", buttons })
  }
  return { name: draft.name, language: draft.language, category: draft.category, components }
}

type MetaComponent = { type?: string; format?: string; text?: string; example?: { body_text?: string[][] }; buttons?: { type?: string; text?: string; url?: string; phone_number?: string }[] }

/** Why a template made in Meta's own dashboard cannot be sent from here yet, or null when it can. */
export function unsupportedReason(list: MetaComponent[]): string | null {
  for (const component of list) {
    const type = component.type?.toUpperCase()
    if (type === "HEADER" && component.format && component.format.toUpperCase() !== "TEXT") return `It has a ${component.format.toLowerCase()} heading, which LeadHub cannot send yet.`
    if (type === "HEADER" && component.text && variableIndexes(component.text).length > 0) return "Its heading has a blank to fill in, which LeadHub cannot send yet."
    if (type === "CAROUSEL") return "It is a carousel, which LeadHub cannot send yet."
    if (type === "LIMITED_TIME_OFFER") return "It is a limited-time offer, which LeadHub cannot send yet."
    if (type === "BODY" && /\{\{\s*[a-z_]+\s*\}\}/i.test(component.text ?? "")) return "It uses named blanks, which LeadHub cannot fill in yet."
    if (type === "BUTTONS") {
      for (const button of component.buttons ?? []) {
        const buttonType = button.type?.toUpperCase()
        if (buttonType !== "QUICK_REPLY" && buttonType !== "URL" && buttonType !== "PHONE_NUMBER") return `It has a ${(button.type ?? "special").toLowerCase().replace(/_/g, " ")} button, which LeadHub cannot send yet.`
        if (buttonType === "URL" && /\{\{/.test(button.url ?? "")) return "Its website button has a blank in the address, which LeadHub cannot fill in yet."
      }
    }
  }
  return null
}

/** Reads a template that was made in Meta's own dashboard into our shape, so it can be listed and sent here. */
export function contentFromMeta(components: unknown): TemplateContent {
  const list = (Array.isArray(components) ? components : []) as MetaComponent[]
  const find = (type: string) => list.find((component) => component.type?.toUpperCase() === type)
  const body = find("BODY")?.text ?? ""
  const examples = find("BODY")?.example?.body_text?.[0] ?? []
  const variables = variableIndexes(body).sort((a, b) => a - b).map((index) => ({ index, label: `Blank ${index}`, example: examples[index - 1] ?? "", source: "NONE" as const }))
  const buttons: TemplateButton[] = []
  for (const button of find("BUTTONS")?.buttons ?? []) {
    const type = button.type?.toUpperCase()
    if (type === "QUICK_REPLY" && button.text) buttons.push({ type: "QUICK_REPLY", text: button.text })
    else if (type === "URL" && button.text && button.url) buttons.push({ type: "URL", text: button.text, url: button.url })
    else if (type === "PHONE_NUMBER" && button.text && button.phone_number) buttons.push({ type: "PHONE_NUMBER", text: button.text, phone: button.phone_number })
  }
  const header = find("HEADER")
  return { header: header?.text ? header.text : null, body, variables, footer: find("FOOTER")?.text ?? null, buttons, unsupported: unsupportedReason(list) }
}

export type TemplateStatus = "PENDING" | "APPROVED" | "REJECTED" | "PAUSED" | "DISABLED"
export function statusFromMeta(value: unknown): TemplateStatus | null {
  switch (typeof value === "string" ? value.toUpperCase() : "") {
    case "APPROVED": return "APPROVED"
    case "PENDING": case "IN_APPEAL": case "PENDING_DELETION": return "PENDING"
    case "REJECTED": return "REJECTED"
    case "PAUSED": case "FLAGGED": return "PAUSED"
    case "DISABLED": return "DISABLED"
    default: return null
  }
}
export function categoryFromMeta(value: unknown): TemplateCategory | null {
  const upper = typeof value === "string" ? value.toUpperCase() : ""
  return upper === "MARKETING" || upper === "UTILITY" || upper === "AUTHENTICATION" ? upper : null
}

export type FillContext = { firstName: string | null; company: string }

/** What to put in a blank before the telecaller edits it. */
export function defaultValue(variable: TemplateVariable, context: FillContext): string {
  if (variable.source === "FIRST_NAME") return context.firstName ?? ""
  if (variable.source === "COMPANY") return context.company
  return ""
}

export function firstNameOf(name: string | null | undefined): string | null {
  const first = (name ?? "").trim().split(/\s+/)[0]
  return first ? first.slice(0, 40) : null
}

/** The message as the person will read it, with each blank filled. A blank without a value stays visible as {{n}}. */
export function renderBody(content: Pick<TemplateContent, "body">, values: Record<number, string>): string {
  return content.body.replace(VARIABLE, (whole, n: string) => (values[Number(n)]?.trim() ? values[Number(n)].trim() : whole))
}

/** Meta does not allow line breaks, tabs or runs of spaces inside a value. */
export function cleanValue(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, 1024)
}

/** The "components" Meta wants when sending a template. Returns an error message when a blank is empty. */
export function buildSendComponents(content: TemplateContent, values: Record<number, string>): { ok: true; components: unknown[] } | { ok: false; message: string } {
  const used = variableIndexes(content.body).sort((a, b) => a - b)
  if (used.length === 0) return { ok: true, components: [] }
  const parameters: { type: "text"; text: string }[] = []
  for (const n of used) {
    const value = cleanValue(values[n] ?? "")
    if (!value) return { ok: false, message: `Fill in ${content.variables.find((item) => item.index === n)?.label ?? `blank ${n}`}.` }
    parameters.push({ type: "text", text: value })
  }
  return { ok: true, components: [{ type: "body", parameters }] }
}
