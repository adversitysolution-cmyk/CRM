import { isIP } from "node:net"

/** Validate without fetching the destination. The server only issues an HTTP redirect. */
export function validateQrDestination(input: string): { ok: true; url: string } | { ok: false; message: string } {
  const value = input.trim()
  if (value.length > 2048) return { ok: false, message: "The link is too long" }
  if (!/^https:\/\//i.test(value)) return { ok: false, message: "Enter a full HTTPS link" }
  let url: URL
  try { url = new URL(value) } catch { return { ok: false, message: "Enter a valid HTTPS link" } }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return { ok: false, message: "Enter a public HTTPS link without login details" }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "")
  if (isIP(host) || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".invalid") || !host.includes(".")) return { ok: false, message: "Use a public website hostname" }
  if (/\s|[\u0000-\u001f\u007f]/.test(value)) return { ok: false, message: "The link contains invalid characters" }
  return { ok: true, url: url.toString() }
}
