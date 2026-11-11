import { escapeHtml } from "@/lib/html"

export type OfferEmailInput = {
  kind: "OFFER" | "APOLOGY"
  organizationName: string
  recipientName: string | null
  offerName: string
  benefit: string
  terms: string
  code: string
  validUntil: string | null
  /** For an apology: what sold out. */
  productTitle?: string
  note: string | null
  claimUrl: string
  unsubscribeUrl: string
}

const firstName = (name: string | null) => (name ? name.trim().split(/\s+/)[0] : "")

/**
 * The email that carries a person's own offer code. The apology version owns up that what they wanted sold out; neither
 * version pressures anyone, and everything typed by people is escaped.
 */
export function buildOfferEmail(input: OfferEmailInput) {
  const greeting = firstName(input.recipientName) ? `Hi ${firstName(input.recipientName)},` : "Hello,"
  const intro =
    input.kind === "APOLOGY"
      ? `We are sorry: ${input.productTitle ?? "the product you asked about"} sold out before we could get one to you. You asked about it first, so we would like to give you something in return.`
      : `${input.organizationName} has an offer for you.`
  const subject = input.kind === "APOLOGY" ? `Sorry, it sold out. Here is something for you` : `${input.offerName}: your personal code`
  const valid = input.validUntil ? `Valid until ${input.validUntil}.` : "There is no end date."

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0b1020">
<p style="font-size:16px;margin:0 0 12px">${escapeHtml(greeting)}</p>
<p style="font-size:15px;line-height:1.55;margin:0 0 14px">${escapeHtml(intro)}</p>
${input.note ? `<p style="margin:0 0 14px;padding:12px 14px;background-color:#f5f8ff;border-left:3px solid #1212c8;font-size:14px;line-height:1.5;color:#243053">${escapeHtml(input.note)}</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dce3f5;border-radius:12px"><tr><td style="padding:18px">
<p style="margin:0 0 4px;font-size:13px;color:#6b7390">${escapeHtml(input.offerName)}</p>
<p style="margin:0 0 12px;font-size:18px;font-weight:bold">${escapeHtml(input.benefit)}</p>
<p style="margin:0 0 4px;font-size:12px;color:#6b7390">Your personal code</p>
<p style="margin:0 0 10px;font-size:26px;font-weight:bold;letter-spacing:3px;color:#1212c8;font-family:Courier New,monospace">${escapeHtml(input.code)}</p>
<p style="margin:0;font-size:13px;color:#4b5575">${escapeHtml(valid)} It can be used once, by you. Show this code to ${escapeHtml(input.organizationName)}.</p>
</td></tr></table>
<p style="margin:20px 0"><a href="${escapeHtml(input.claimUrl)}" style="display:inline-block;background-color:#1212c8;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:10px">See the offer and its terms</a></p>
<p style="font-size:12px;line-height:1.6;color:#777;border-top:1px solid #e5e5e5;margin-top:28px;padding-top:14px">You are receiving this from ${escapeHtml(input.organizationName)}. <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#777">Unsubscribe</a></p>
</div>`

  const text = [
    greeting,
    "",
    intro,
    ...(input.note ? ["", input.note] : []),
    "",
    input.offerName,
    input.benefit,
    `Your personal code: ${input.code}`,
    `${valid} It can be used once, by you.`,
    ...(input.terms ? ["", `Terms: ${input.terms}`] : []),
    "",
    `See the offer: ${input.claimUrl}`,
    "",
    `Unsubscribe: ${input.unsubscribeUrl}`,
  ].join("\n")
  return { subject, html, text }
}
