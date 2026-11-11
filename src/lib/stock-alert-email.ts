import { escapeHtml } from "@/lib/html"

export type StockAlertEmailInput = {
  organizationName: string
  recipientName: string | null
  productName: string
  versionLabel: string
  price: string | null
  details: { label: string; value: string }[]
  imageUrl: string | null
  /** How many are really in stock at this moment. Never more than the real number. */
  available: number
  note: string | null
  detailsUrl: string
  unsubscribeUrl: string
  /** A restock (the default) or a price drop. A price drop also says what it cost before. */
  kind?: "RESTOCK" | "PRICE_DROP"
  oldPrice?: string | null
}

const firstName = (name: string | null) => (name ? name.trim().split(/\s+/)[0] : "")

/**
 * The email people get when something they asked about is back. It says plainly that items cannot be held and go to whoever
 * acts first, and the number it quotes is the real stock at the moment of sending. Everything typed by people is escaped.
 */
export function buildStockAlertEmail(input: StockAlertEmailInput) {
  const title = input.versionLabel ? `${input.productName} (${input.versionLabel})` : input.productName
  const greeting = firstName(input.recipientName) ? `Hi ${firstName(input.recipientName)},` : "Hello,"
  const count = input.available === 1 ? "1 is available right now" : `${input.available} are available right now`
  const fairness = "We cannot hold items for anyone, so they go to whoever acts first. We are letting people know in the order they asked."
  const priceDrop = input.kind === "PRICE_DROP"
  const subject = priceDrop ? `Price drop: ${title}` : `${title} is back in stock`
  const headline = priceDrop
    ? `You asked ${input.organizationName} about <strong>${escapeHtml(title)}</strong>. The price has just come down${input.oldPrice && input.price ? `, from ${escapeHtml(input.oldPrice)} to ${escapeHtml(input.price)}` : ""}.`
    : `You asked ${escapeHtml(input.organizationName)} about <strong>${escapeHtml(title)}</strong>. It has just come back in stock.`
  const headlineText = priceDrop
    ? `You asked ${input.organizationName} about ${title}. The price has just come down${input.oldPrice && input.price ? `, from ${input.oldPrice} to ${input.price}` : ""}.`
    : `You asked ${input.organizationName} about ${title}. It has just come back in stock.`

  const detailRows = input.details
    .slice(0, 8)
    .map((item) => `<tr><td style="padding:2px 12px 2px 0;color:#6b7390;font-size:13px">${escapeHtml(item.label)}</td><td style="padding:2px 0;font-size:13px;color:#0b1020">${escapeHtml(item.value)}</td></tr>`)
    .join("")
  const note = input.note ? `<p style="margin:16px 0;padding:12px 14px;background-color:#f5f8ff;border-left:3px solid #1212c8;font-size:14px;line-height:1.5;color:#243053">${escapeHtml(input.note)}</p>` : ""

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0b1020">
<p style="font-size:16px;margin:0 0 12px">${escapeHtml(greeting)}</p>
<p style="font-size:15px;line-height:1.55;margin:0 0 8px">${headline}</p>
<p style="font-size:15px;line-height:1.55;margin:0 0 8px">${escapeHtml(count.charAt(0).toUpperCase() + count.slice(1))}. ${escapeHtml(fairness)}</p>
${note}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid #dce3f5;border-radius:12px"><tr>
${input.imageUrl ? `<td width="150" style="padding:12px;vertical-align:top"><img src="${escapeHtml(input.imageUrl)}" alt="${escapeHtml(title)}" width="130" style="display:block;border-radius:8px;max-width:100%"></td>` : ""}
<td style="padding:12px;vertical-align:top"><p style="margin:0 0 4px;font-size:16px;font-weight:bold">${escapeHtml(input.productName)}</p>${input.versionLabel ? `<p style="margin:0 0 6px;font-size:13px;color:#4b5575">${escapeHtml(input.versionLabel)}</p>` : ""}${input.price ? `<p style="margin:0 0 8px;font-size:18px;font-weight:bold;color:#1212c8">${escapeHtml(input.price)}</p>` : ""}${detailRows ? `<table role="presentation" cellpadding="0" cellspacing="0">${detailRows}</table>` : ""}</td>
</tr></table>
<p style="margin:20px 0"><a href="${escapeHtml(input.detailsUrl)}" style="display:inline-block;background-color:#1212c8;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:10px">View details</a></p>
<p style="font-size:12px;line-height:1.6;color:#777;border-top:1px solid #e5e5e5;margin-top:28px;padding-top:14px">You are receiving this because you asked ${escapeHtml(input.organizationName)} about this product. <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#777">Unsubscribe</a></p>
</div>`

  const text = [
    greeting,
    "",
    headlineText,
    `${count.charAt(0).toUpperCase() + count.slice(1)}. ${fairness}`,
    ...(input.note ? ["", input.note] : []),
    "",
    title,
    ...(input.price ? [input.price] : []),
    ...input.details.slice(0, 8).map((item) => `${item.label}: ${item.value}`),
    "",
    `View details: ${input.detailsUrl}`,
    "",
    `You are receiving this because you asked ${input.organizationName} about this product. Unsubscribe: ${input.unsubscribeUrl}`,
  ].join("\n")

  return { subject, html, text }
}
