import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"
import { load } from "cheerio"
import type { CampaignEmail, CampaignRecipient } from "@prisma/client"
import { env } from "@/lib/env"
import { escapeHtml } from "@/lib/html"
import { parseCampaignSettings } from "@/lib/campaign-settings"

function signature(purpose: string, id: string, detail = "") {
  return createHmac("sha256", env.ENCRYPTION_KEY).update(`${purpose}:${id}:${detail}`).digest("hex")
}
export function campaignToken(purpose: string, id: string, detail = "") { return signature(purpose, id, detail) }
export function validCampaignToken(purpose: string, id: string, token: string, detail = "") {
  if (!/^[0-9a-f]{64}$/i.test(token)) return false
  return timingSafeEqual(Buffer.from(signature(purpose, id, detail), "hex"), Buffer.from(token, "hex"))
}

export function campaignPublicBase() { return (process.env.CAMPAIGN_PUBLIC_URL || env.APP_URL).replace(/\/$/, "") }

export function composeCampaignEmail(email: Pick<CampaignEmail, "html" | "text" | "senderName" | "settings">, recipient: Pick<CampaignRecipient, "id" | "name" | "email">, campaignName: string) {
  const settings = parseCampaignSettings(email.settings)
  const base = campaignPublicBase()
  const unsubscribeUrl = `${base}/api/campaigns/unsubscribe/${recipient.id}?token=${campaignToken("unsubscribe", recipient.id)}`
  const viewUrl = `${base}/api/campaigns/view/${recipient.id}?token=${campaignToken("view", recipient.id)}`
  const $ = load(email.html || "", null, false)
  $("a[href]").each((_index, node) => {
    const original = $(node).attr("href") || ""
    if (!/^https?:\/\//i.test(original)) return
    let destination: URL
    try { destination = new URL(original) } catch { return }
    if (settings.utmTracking) {
      destination.searchParams.set("utm_source", "leadhub")
      destination.searchParams.set("utm_medium", "email")
      destination.searchParams.set("utm_campaign", settings.utmCampaign || campaignName.toLowerCase().replace(/[^a-z0-9]+/g, "-"))
    }
    const url = destination.toString()
    $(node).attr("href", `${base}/api/campaigns/click/${recipient.id}?url=${encodeURIComponent(url)}&token=${campaignToken("click", recipient.id, url)}`)
  })
  const top = [settings.viewInBrowser ? `<p style="font:12px Arial,sans-serif;text-align:center;color:#777"><a href="${escapeHtml(viewUrl)}">View in browser</a></p>` : "",
    settings.headerText ? `<p style="font:13px Arial,sans-serif;color:#666">${escapeHtml(settings.headerText)}</p>` : ""].join("")
  const bottom = `<div style="border-top:1px solid #e5e5e5;margin-top:32px;padding-top:16px;font:12px/1.6 Arial,sans-serif;color:#777">${settings.footerText ? `<p>${escapeHtml(settings.footerText)}</p>` : ""}<p>You received this email from ${escapeHtml(email.senderName || campaignName)}. <a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a></p></div>`
  const pixel = `<img src="${base}/api/campaigns/open/${recipient.id}?token=${campaignToken("open", recipient.id)}" width="1" height="1" alt="" style="display:none">`
  return {
    html: `${top}${$.html()}${bottom}${pixel}`,
    text: `${settings.headerText ? `${settings.headerText}\n\n` : ""}${email.text || ""}\n\n${settings.footerText ? `${settings.footerText}\n` : ""}Unsubscribe: ${unsubscribeUrl}`,
    to: settings.personalizeTo && recipient.name ? { name: recipient.name.replace(/[\r\n]/g, " "), address: recipient.email } : recipient.email,
    unsubscribeUrl,
  }
}
