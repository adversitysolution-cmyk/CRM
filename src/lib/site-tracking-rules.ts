import { randomBytes } from "node:crypto"

/** Pure rules for website tracking: which sites may report, what is kept from an address, and how visits become signals. */

export const TRACKING_RETENTION_DAYS = 90
/** A known lead's visits are reported to their owner at most this often, so browsing a site is never a stream of alerts. */
export const SITE_NOTE_WINDOW_MS = 6 * 3_600_000
/** The same page twice within this long is a refresh. */
export const VIEW_REFRESH_MS = 20_000
export const MAX_DOMAINS = 10

export function newTrackingKey(): string {
  return `lh_${randomBytes(15).toString("base64url")}`
}

export const isTrackingKey = (value: unknown): value is string => typeof value === "string" && /^lh_[A-Za-z0-9_-]{20}$/.test(value)
export const isVisitorKey = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{16,40}$/.test(value)

/** "https://www.TechNest.in:8080/shop" -> "technest.in". Null when it is not a plausible host name. */
export function normalizeHost(input: string): string | null {
  const text = input.trim().toLowerCase()
  if (!text) return null
  let host = text
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(text) ? text : `https://${text}`).hostname
  } catch {
    return null
  }
  host = host.replace(/^www\./, "").replace(/\.$/, "")
  if (host.length > 253) return null
  if (host === "localhost") return host
  return /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(host) ? host : null
}

/** A list typed into a box (commas, spaces or lines) as clean, distinct hosts. */
export function parseDomains(raw: string): { ok: true; domains: string[] } | { ok: false; bad: string } {
  const parts = raw.split(/[\s,;]+/).map((part) => part.trim()).filter(Boolean)
  const domains: string[] = []
  for (const part of parts) {
    const host = normalizeHost(part)
    if (!host) return { ok: false, bad: part.slice(0, 60) }
    if (!domains.includes(host)) domains.push(host)
  }
  if (domains.length > MAX_DOMAINS) return { ok: false, bad: `more than ${MAX_DOMAINS} sites` }
  return { ok: true, domains }
}

/** The site itself or any of its sub-sites (shop.technest.in is allowed by technest.in). */
export function hostAllowed(domains: string[], host: string | null): boolean {
  if (!host) return false
  const clean = normalizeHost(host)
  if (!clean) return false
  return domains.some((domain) => clean === domain || clean.endsWith(`.${domain}`))
}

/** What is kept of a page address: host and path only. The query string and fragment can hold names, tokens or search words, so they are never stored. */
export function cleanPage(raw: unknown): { host: string; path: string } | null {
  if (typeof raw !== "string" || raw.length > 2000) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  const host = normalizeHost(url.hostname)
  if (!host) return null
  let path = url.pathname || "/"
  try {
    path = decodeURI(path)
  } catch {
    // keep it as sent
  }
  path = path.replace(/[\u0000-\u001f]/g, "").slice(0, 200)
  if (path.length > 1) path = path.replace(/\/+$/, "") || "/"
  return { host, path }
}

/** Where a visit came from: the campaign tag the link carried, else the site that sent them, else direct. */
export function sourceOf(input: { utmSource?: unknown; referrer?: unknown; ownHost: string }): string {
  if (typeof input.utmSource === "string") {
    const tag = input.utmSource.trim().toLowerCase().replace(/[^a-z0-9 _.-]/g, "").slice(0, 40)
    if (tag) return tag
  }
  if (typeof input.referrer === "string" && input.referrer) {
    try {
      const host = normalizeHost(new URL(input.referrer).hostname)
      if (host && host !== input.ownHost && !host.endsWith(`.${input.ownHost}`)) return host
    } catch {
      // not an address
    }
  }
  return "direct"
}

export type ProductPage = { id: string; productUrl: string | null }

/** The catalogue product a page is for, found by comparing the page with the "link to this product on your website" saved on each product. */
export function matchProduct(products: ProductPage[], page: { host: string; path: string }): string | null {
  for (const product of products) {
    if (!product.productUrl) continue
    const own = cleanPage(product.productUrl)
    if (own && own.host === page.host && own.path.toLowerCase() === page.path.toLowerCase()) return product.id
  }
  return null
}

/** "Visited your website: MacBook Air, Pricing and 2 more pages". */
export function describeVisit(labels: string[]): string {
  const shown = [...new Set(labels.map((label) => label.trim()).filter(Boolean))]
  if (!shown.length) return "Visited your website"
  const head = shown.slice(0, 2).join(", ")
  const more = shown.length - 2
  return `Visited your website: ${head}${more > 0 ? ` and ${more} more page${more === 1 ? "" : "s"}` : ""}`.slice(0, 280)
}
