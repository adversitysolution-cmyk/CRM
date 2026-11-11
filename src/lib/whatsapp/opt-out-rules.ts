/** Pure rules for reading a customer's "stop" or "start" reply. Only a message that says nothing else counts, so "do not stop the delivery" never opts anyone out. */

const STOP_PHRASES = new Set([
  "stop", "stop all", "stop messages", "stop messaging", "stop texting", "stop promotions", "stop offers", "stop marketing", "stop sending", "stop sending messages",
  "unsubscribe", "unsubscribe me", "opt out", "optout", "opt me out", "cancel", "end", "quit", "remove me", "remove my number", "do not message", "do not message me", "dont message", "dont message me",
  "do not contact", "do not contact me", "dont contact me", "no more messages", "no more messages please",
  "band karo", "message band karo", "mat bhejo", "message mat bhejo", "msg band karo", "msg mat bhejo",
  "रोको", "बंद करो", "मैसेज बंद करो", "मैसेज मत भेजो",
])

const START_PHRASES = new Set(["start", "unstop", "subscribe", "resume", "opt in", "optin", "start messages", "start messaging", "yes start", "chalu karo", "शुरू करो"])

/** Lowercases, drops punctuation, emoji and filler like "please", and collapses spaces. */
export function normaliseReply(body: string): string {
  return body
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\p{P}\p{S}]/gu, " ")
    .replace(/\b(please|pls|plz|thanks|thank you|ok|okay)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export type ReplyKind = "stop" | "start" | null

export function classifyReply(body: string | null | undefined): ReplyKind {
  if (!body || body.length > 80) return null
  const text = normaliseReply(body)
  if (!text) return null
  if (STOP_PHRASES.has(text)) return "stop"
  if (START_PHRASES.has(text)) return "start"
  return null
}

export const STOP_CONFIRMATION = "You will not get any more messages from {company} on WhatsApp. If you change your mind, reply START."
export const START_CONFIRMATION = "Thank you. You will get messages from {company} on WhatsApp again. Reply STOP at any time to stop them."

export const fillCompany = (text: string, company: string) => text.replaceAll("{company}", company)
