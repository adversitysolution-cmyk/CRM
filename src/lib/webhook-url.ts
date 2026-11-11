import "server-only"

import { isIP } from "node:net"
import { lookup } from "node:dns/promises"

function isPrivateIpv4(address: string) {
  const parts = address.split(".").map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true
  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  )
}

function isPrivateIp(address: string) {
  const normalized = address.toLowerCase().split("%")[0]
  if (isIP(normalized) === 4) return isPrivateIpv4(normalized)
  if (isIP(normalized) !== 6) return true

  if (normalized === "::" || normalized === "::1") return true
  if (normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice("::ffff:".length)
    return isIP(mapped) !== 4 || isPrivateIpv4(mapped)
  }
  return false
}

export async function validateWebhookUrl(input: string): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  let url: URL
  try {
    url = new URL(input)
  } catch {
    return { ok: false, message: "Enter a valid webhook URL" }
  }

  if (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && url.protocol === "http:")) {
    return { ok: false, message: "Webhook URLs must use HTTPS" }
  }
  if (url.username || url.password) return { ok: false, message: "Webhook URLs cannot contain credentials" }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase()
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    return { ok: false, message: "Webhook URLs cannot target a local address" }
  }

  try {
    const addresses = isIP(hostname)
      ? [{ address: hostname }]
      : await lookup(hostname, { all: true, verbatim: true })
    if (addresses.length === 0 || addresses.some(({ address }) => isPrivateIp(address))) {
      return { ok: false, message: "Webhook URLs cannot target a private or reserved network" }
    }
  } catch {
    return { ok: false, message: "Webhook hostname could not be resolved" }
  }

  return { ok: true, url: url.toString() }
}
