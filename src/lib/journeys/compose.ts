import "server-only"
import { load } from "cheerio"
import { campaignPublicBase, campaignToken } from "@/lib/campaign-delivery"
import { escapeHtml } from "@/lib/html"
import { normalizeLink } from "@/lib/journeys/email-links"

/**
 * Builds the message actually sent to one lead. Every http(s) link is routed
 * through a signed click redirect so clicks can be recorded; whether a click
 * counts as engagement is decided later by comparing the clicked URL with the
 * message's trackedUrl (or any link, in "any" mode). The unsubscribe link and
 * open pixel are added here by the system, so they can never be mistaken for
 * the tracked link.
 */
export function composeJourneyEmail(params: {
  html: string
  text: string
  messageId: string
  senderName: string
}) {
  const base = campaignPublicBase()
  const id = params.messageId
  const unsubscribeUrl = `${base}/api/journeys/unsubscribe/${id}?token=${campaignToken("junsub", id)}`
  const $ = load(params.html, null, false)
  $("a[href]").each((_i, node) => {
    const destination = normalizeLink($(node).attr("href") || "")
    if (!destination) return
    $(node).attr("href", `${base}/api/journeys/click/${id}?url=${encodeURIComponent(destination)}&token=${campaignToken("jclick", id, destination)}`)
  })
  const footer = `<div style="border-top:1px solid #e5e5e5;margin-top:32px;padding-top:16px;font:12px/1.6 Arial,sans-serif;color:#777"><p>You received this email from ${escapeHtml(params.senderName)}. <a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a></p></div>`
  const pixel = `<img src="${base}/api/journeys/open/${id}?token=${campaignToken("jopen", id)}" width="1" height="1" alt="" style="display:none">`
  return {
    html: `${$.html()}${footer}${pixel}`,
    text: `${params.text}\n\nUnsubscribe: ${unsubscribeUrl}`,
    unsubscribeUrl,
  }
}
