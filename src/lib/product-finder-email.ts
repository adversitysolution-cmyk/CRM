import { escapeHtml } from "@/lib/html"

export type FinderEmailItem = { title: string; price: string | null; imageUrl: string | null; url: string | null }

/** The reply to someone who asked about a product we have: what matches and where to get it. Everything typed by people is escaped. */
export function buildFinderEmail(input: { organizationName: string; recipientName: string | null; wantText: string; items: FinderEmailItem[]; unsubscribeUrl: string }) {
  const first = input.recipientName?.trim().split(/\s+/)[0]
  const greeting = first ? `Hi ${first},` : "Hello,"
  const subject = `We have what you asked about`
  const cards = input.items
    .slice(0, 5)
    .map(
      (item) => `<tr><td style="padding:12px;border:1px solid #dce3f5;border-radius:12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
${item.imageUrl ? `<td width="110" style="vertical-align:top;padding-right:12px"><img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)}" width="96" style="display:block;border-radius:8px"></td>` : ""}
<td style="vertical-align:top"><p style="margin:0 0 4px;font-size:15px;font-weight:bold">${escapeHtml(item.title)}</p>${item.price ? `<p style="margin:0 0 8px;font-size:16px;font-weight:bold;color:#1212c8">${escapeHtml(item.price)}</p>` : ""}${item.url ? `<a href="${escapeHtml(item.url)}" style="display:inline-block;background-color:#1212c8;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:9px 16px;border-radius:8px">View and buy</a>` : `<p style="margin:0;font-size:13px;color:#4b5575">Reply to this email or visit us to get it.</p>`}</td>
</tr></table></td></tr><tr><td style="height:10px"></td></tr>`,
    )
    .join("")
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0b1020">
<p style="font-size:16px;margin:0 0 12px">${escapeHtml(greeting)}</p>
<p style="font-size:15px;line-height:1.55;margin:0 0 14px">Good news. You asked ${escapeHtml(input.organizationName)} about <strong>${escapeHtml(input.wantText)}</strong>, and we have it.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cards}</table>
<p style="font-size:12px;line-height:1.6;color:#777;border-top:1px solid #e5e5e5;margin-top:24px;padding-top:14px">You are receiving this because you asked ${escapeHtml(input.organizationName)} about this product. <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#777">Unsubscribe</a></p>
</div>`
  const text = [
    greeting,
    "",
    `Good news. You asked ${input.organizationName} about ${input.wantText}, and we have it.`,
    "",
    ...input.items.slice(0, 5).flatMap((item) => [item.title + (item.price ? `, ${item.price}` : ""), item.url ? `View and buy: ${item.url}` : "Reply to this email or visit us to get it.", ""]),
    `Unsubscribe: ${input.unsubscribeUrl}`,
  ].join("\n")
  return { subject, html, text }
}
