import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { checkVerifyHandshake, parseWebhook, parseWebhookBody, verifyWebhookSignature } from "@/lib/whatsapp/webhook"
import { processWebhook } from "@/lib/whatsapp/process"
import { secretsFor } from "@/lib/whatsapp/webhook-secrets"
import { getClientIp, rateLimit } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

const MAX_BODY_BYTES = 1_000_000

/** Meta calls this once with a challenge when the webhook is saved in the Meta dashboard. */
export async function GET(request: Request) {
  const result = checkVerifyHandshake(new URL(request.url).searchParams, env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)
  if (!result.ok) return new NextResponse("Forbidden", { status: 403 })
  return new NextResponse(result.challenge, { status: 200, headers: { "Content-Type": "text/plain" } })
}

/**
 * Meta posts every incoming message and every delivery update here. The body is only trusted after its signature
 * checks out against the app secret. A transient failure answers 500 so Meta sends the same event again; processing
 * is safe to repeat.
 */
export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "0")
  if (length > MAX_BODY_BYTES) return new NextResponse("Too large", { status: 413 })
  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) return new NextResponse("Too large", { status: 413 })
  let payload: unknown
  try {
    payload = parseWebhookBody(raw)
  } catch {
    return new NextResponse("Bad request", { status: 400 })
  }
  const parsed = parseWebhook(payload)
  const signature = request.headers.get("x-hub-signature-256")
  // LeadHub's own app first. Only when that does not match are the secrets of the apps behind the numbers named in the request tried.
  let trusted = verifyWebhookSignature(raw, signature, env.WHATSAPP_APP_SECRET)
  if (!trusted && signature) {
    if (!(await rateLimit(`wa-sig:${getClientIp(request)}`, 120, 60_000)).allowed) return new NextResponse("Too many requests", { status: 429 })
    trusted = (await secretsFor(payload, "")).some((secret) => verifyWebhookSignature(raw, signature, secret))
  }
  if (!trusted) return new NextResponse("Invalid signature", { status: 401 })

  const first = parsed.messages[0]?.phoneNumberId ?? parsed.statuses[0]?.phoneNumberId ?? parsed.others[0]?.phoneNumberId ?? null
  const field = parsed.messages.length > 0 ? "messages" : parsed.statuses.length > 0 ? "statuses" : (parsed.others[0]?.field ?? "unknown")
  const event = await prisma.whatsAppWebhookEvent.create({ data: { field, phoneNumberId: first, signatureValid: true, payload: payload as object } })
  try {
    const summary = await processWebhook(payload)
    await prisma.whatsAppWebhookEvent.update({ where: { id: event.id }, data: { processedAt: new Date() } })
    return NextResponse.json({ ok: true, ...summary })
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "unknown"
    await prisma.whatsAppWebhookEvent.update({ where: { id: event.id }, data: { error: message } }).catch(() => undefined)
    console.error(JSON.stringify({ event: "whatsapp_webhook_failed", error: message }))
    return new NextResponse("Try again", { status: 500 })
  }
}
