/**
 * Where a person is in their relationship with the company, worked out from what we already store.
 * Nothing here is saved; it is the same answer wherever it is shown.
 */

export type Lifecycle = "waiting" | "new" | "active" | "nurturing" | "inactive" | "customer" | "lost"

export const LIFECYCLE_LABEL: Record<Lifecycle, string> = {
  waiting: "Waiting for a pipeline",
  new: "New",
  active: "In conversation",
  nurturing: "Nurturing",
  inactive: "Inactive",
  customer: "Customer",
  lost: "Lost",
}

export const LIFECYCLE_HINT: Record<Lifecycle, string> = {
  waiting: "Not in a pipeline yet.",
  new: "Nobody has spoken to them yet.",
  active: "Someone has been in touch and the lead is still open.",
  nurturing: "Did not buy yet. Getting light, helpful messages over the coming weeks.",
  inactive: "No contact for a long time, so set aside. It comes back by itself if they get in touch.",
  customer: "They bought. Sales follow-ups stop.",
  lost: "Closed as lost. It can come back at the recycle date.",
}

export function lifecycleOf(lead: { stageId: string | null; isWonStage: boolean; isLostStage: boolean; lastContactedAt: Date | null; hasPurchase?: boolean; receivedAnswer?: boolean; dormant?: boolean; nurturing?: boolean }): Lifecycle {
  if (lead.isWonStage || lead.hasPurchase) return "customer"
  if (lead.isLostStage) return "lost"
  if (lead.dormant) return "inactive"
  if (!lead.stageId) return "waiting"
  if (lead.nurturing) return "nurturing"
  if (lead.lastContactedAt || lead.receivedAnswer) return "active"
  return "new"
}

/** What a person has agreed to, per channel, kept separate because a "yes" to one is not a "yes" to the other. */
export type ConsentRow = { channel: string; status: "yes" | "no" | "unknown"; text: string }

export function describeConsent(input: {
  email: string | null
  emailStatus: "PENDING" | "SUBSCRIBED" | "UNSUBSCRIBED" | null
  emailConfirmedAt: Date | null
  phone: string | null
  contact: { optInAt: Date | null; optInSource: string | null; optOutAt: Date | null; notOnWhatsAppAt: Date | null; blockedAt: Date | null; lastInboundAt: Date | null } | null
  now: Date
  dateLabel: (date: Date) => string
}): ConsentRow[] {
  const rows: ConsentRow[] = []
  if (input.email) {
    if (input.emailStatus === "SUBSCRIBED") rows.push({ channel: "Email offers", status: "yes", text: input.emailConfirmedAt ? `Confirmed ${input.dateLabel(input.emailConfirmedAt)}` : "Confirmed" })
    else if (input.emailStatus === "UNSUBSCRIBED") rows.push({ channel: "Email offers", status: "no", text: "Unsubscribed" })
    else rows.push({ channel: "Email offers", status: "unknown", text: "Not confirmed. Service emails only." })
  }
  if (input.phone) {
    const contact = input.contact
    if (contact?.blockedAt) rows.push({ channel: "WhatsApp", status: "no", text: "Blocked by your team" })
    else if (contact?.optOutAt) rows.push({ channel: "WhatsApp offers", status: "no", text: `Opted out ${input.dateLabel(contact.optOutAt)}` })
    else if (contact?.notOnWhatsAppAt) rows.push({ channel: "WhatsApp", status: "no", text: "This number is not on WhatsApp" })
    else {
      rows.push(
        contact?.optInAt
          ? { channel: "WhatsApp offers", status: "yes", text: `Agreed ${input.dateLabel(contact.optInAt)}${contact.optInSource ? ` (${contact.optInSource})` : ""}` }
          : { channel: "WhatsApp offers", status: "unknown", text: "Has not agreed to offers. Replies and utility messages only." },
      )
      const open = contact?.lastInboundAt && input.now.getTime() - contact.lastInboundAt.getTime() < 24 * 3_600_000
      rows.push({ channel: "WhatsApp replies", status: open ? "yes" : "unknown", text: open ? "They wrote in the last 24 hours, so you can reply freely." : "Outside 24 hours, start with an approved template." })
    }
  }
  return rows
}
