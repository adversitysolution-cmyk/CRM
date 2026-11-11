const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

export class PayloadTooLargeError extends Error {
  constructor() {
    super("Request payload is too large")
    this.name = "PayloadTooLargeError"
  }
}

export function isSafeExternalHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol
    return protocol === "https:" || protocol === "http:"
  } catch {
    return false
  }
}

/** Rejects cross-site browser mutations before they reach a Server Action. */
export function hasTrustedMutationOrigin(request: Request, configuredAppUrl?: string): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return true

  const origin = request.headers.get("origin")
  if (!origin) return false

  try {
    const suppliedOrigin = new URL(origin).origin
    const allowed = new Set([new URL(request.url).origin])
    if (configuredAppUrl) allowed.add(new URL(configuredAppUrl).origin)
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
    const host = forwardedHost || request.headers.get("host")
    if (host) {
      const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
      const protocol = forwardedProtocol === "http" || forwardedProtocol === "https"
        ? `${forwardedProtocol}:`
        : new URL(request.url).protocol
      allowed.add(`${protocol}//${host}`)
    }
    return allowed.has(suppliedOrigin)
  } catch {
    return false
  }
}

/** Reads streamed request bodies with a hard limit, including chunked requests. */
export async function readRequestText(request: Request, maxBytes: number): Promise<string> {
  const declaredLength = Number(request.headers.get("content-length"))
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new PayloadTooLargeError()
  }

  if (!request.body) return ""
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel()
        throw new PayloadTooLargeError()
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const body = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(body)
}
