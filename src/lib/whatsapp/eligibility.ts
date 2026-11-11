import { windowOpen, WINDOW_HOURS } from "@/lib/whatsapp/window"

export type ChatInputs = {
  planHasWhatsApp: boolean
  stageAllowsWhatsApp: boolean
  hasAccount: boolean
  accountStatus: "CONNECTED" | "DISCONNECTED" | "ERROR" | "PAUSED" | null
  hasPhone: boolean
  /** The company wants a call first, and the answer for this lead. Omitted means no such rule. */
  callRule?: { required: boolean; spokeToThem: boolean }
  contact: { notOnWhatsAppAt: Date | null; blockedAt: Date | null; optOutAt: Date | null; lastInboundAt: Date | null } | null
  now?: Date
}

/**
 * "off": nothing can be sent, and `reason` says why in words a telecaller understands.
 * "template": only an approved template may start the conversation (the 24-hour window is closed).
 * "text": they wrote within 24 hours, so a normal message is allowed.
 */
export type ChatState = { mode: "off" | "template" | "text"; reason: string | null; windowEndsAt: Date | null }

const off = (reason: string): ChatState => ({ mode: "off", reason, windowEndsAt: null })

export function chatState(input: ChatInputs): ChatState {
  const now = input.now ?? new Date()
  if (!input.planHasWhatsApp) return off("WhatsApp is not part of this company's plan.")
  if (!input.stageAllowsWhatsApp) return off("WhatsApp is switched off for this lead's current stage.")
  if (!input.hasAccount) return off("WhatsApp is not connected yet. Ask your admin to connect a number.")
  if (input.accountStatus === "PAUSED") return off("WhatsApp is paused for this company.")
  if (input.accountStatus !== "CONNECTED") return off("The WhatsApp connection needs attention. Ask your admin to check it.")
  if (!input.hasPhone) return off("This lead has no phone number on file.")
  const contact = input.contact
  if (contact?.blockedAt) return off("This number is blocked.")
  if (contact?.notOnWhatsAppAt) return off("This number is not on WhatsApp. Try email or a call instead.")
  if (contact?.optOutAt) return off("They asked not to be messaged on WhatsApp.")
  if (contact?.lastInboundAt && windowOpen(contact.lastInboundAt, now)) {
    return { mode: "text", reason: null, windowEndsAt: new Date(contact.lastInboundAt.getTime() + WINDOW_HOURS * 3_600_000) }
  }
  if (input.callRule?.required && !input.callRule.spokeToThem) return off("Call this person first. WhatsApp opens once a call has reached them. If they write to you first, you can reply straight away.")
  return { mode: "template", reason: contact?.lastInboundAt ? `They last wrote more than ${WINDOW_HOURS} hours ago, so you can only start with an approved template.` : "They have not written to you yet, so you can only start with an approved template.", windowEndsAt: null }
}

/** One tick for sent, two for delivered, two blue for read; failed has its own look. For the little marks beside a message. */
export function tickFor(status: "QUEUED" | "SENT" | "DELIVERED" | "READ" | "FAILED" | "RECEIVED"): { ticks: 0 | 1 | 2; read: boolean; failed: boolean } {
  switch (status) {
    case "SENT": return { ticks: 1, read: false, failed: false }
    case "DELIVERED": return { ticks: 2, read: false, failed: false }
    case "READ": return { ticks: 2, read: true, failed: false }
    case "FAILED": return { ticks: 0, read: false, failed: true }
    default: return { ticks: 0, read: false, failed: false }
  }
}

/** Whether another person may start using WhatsApp chat under the plan's "people who can chat" limit. People who already sent a message always keep access. */
export function mayUseSeat(sendersSoFar: string[], userId: string, limit: number | null): boolean {
  if (limit === null) return true
  if (sendersSoFar.includes(userId)) return true
  return new Set(sendersSoFar).size < limit
}
