import "server-only"

import { isIP } from "node:net"
import { lookup } from "node:dns/promises"
import { request as httpRequest } from "node:http"
import { request as httpsRequest } from "node:https"
import type { LookupFunction } from "node:net"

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

export async function validateWebhookUrl(input: string): Promise<{ ok: true; url: string; address: string } | { ok: false; message: string }> {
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

  let address: string
  try {
    const addresses = isIP(hostname)
      ? [{ address: hostname }]
      : await lookup(hostname, { all: true, verbatim: true })
    if (addresses.length === 0 || addresses.some(({ address }) => isPrivateIp(address))) {
      return { ok: false, message: "Webhook URLs cannot target a private or reserved network" }
    }
    address = addresses[0].address
  } catch {
    return { ok: false, message: "Webhook hostname could not be resolved" }
  }

  return { ok: true, url: url.toString(), address }
}

/**
 * Sends a webhook to the address that validateWebhookUrl approved. The hostname stays in the request (for TLS and the Host header),
 * but the connection goes to the approved address, so a DNS change between the check and the send cannot point it at an internal
 * service.
 */
export function postToPinnedAddress(input: {
  url: string
  address: string
  body: string
  headers: Record<string, string>
  timeoutMs: number
}): Promise<{ status: number }> {
  const url = new URL(input.url)
  const family = input.address.includes(":") ? 6 : 4
  // Connect to the approved address only, whatever name the lookup is asked for.
  const pinned: LookupFunction = (_host, options, callback) => {
    if (options.all) callback(null, [{ address: input.address, family }]);
    else callback(null, input.address, family);
  };
  const send = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = send(
      {
        method: "POST",
        hostname: url.hostname.replace(/^\[|\]$/g, ""),
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        headers: { ...input.headers, host: url.host, "content-length": Buffer.byteLength(input.body) },
        timeout: input.timeoutMs,
        lookup: pinned,
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve({ status: res.statusCode ?? 0 }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Webhook request timed out")));
    req.on("error", reject);
    req.end(input.body);
  });
}
