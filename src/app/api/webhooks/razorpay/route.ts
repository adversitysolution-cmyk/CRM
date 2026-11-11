import { timingSafeEqual } from "node:crypto"
import { Prisma, type SubscriptionStatus } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { hmacSha256Hex } from "@/lib/crypto"
import { PayloadTooLargeError, readRequestText } from "@/lib/request-security"

const MAX_BODY_BYTES = 256 * 1024

function json(body: unknown, status: number) {
  return Response.json(body, { status })
}

/**
 * Maps a Razorpay event name to the resulting subscriptionStatus — this is
 * the whole "auto-flip subscriptionStatus" piece of Sprint 10. Events not
 * listed here are logged (BillingWebhookEvent) and otherwise ignored.
 */
const EVENT_STATUS: Record<string, SubscriptionStatus> = {
  "payment.captured": "ACTIVE",
  "subscription.activated": "ACTIVE",
  "subscription.resumed": "ACTIVE",
  "payment.failed": "SUSPENDED",
  "subscription.charged.failed": "PAST_DUE",
  "subscription.halted": "SUSPENDED",
  "subscription.cancelled": "SUSPENDED",
}

type RazorpayEntity = {
  id: string
  notes?: Record<string, unknown> | null
}

/**
 * Pulls the (entity id, org id) pair out of whichever entity a Razorpay
 * event payload carries — payment events nest under payload.payment.entity,
 * subscription events under payload.subscription.entity. No real checkout
 * flow exists yet to stamp notes.organizationId onto an order/subscription
 * (Sprint 10 built this receiver only, per the "stub the provider" business
 * decision) — this is where that stamped value gets read back out once one
 * does.
 */
function extractEntity(body: Record<string, unknown>): RazorpayEntity | null {
  const payload = body.payload as Record<string, unknown> | undefined
  if (!payload) return null
  const container = (payload.payment ?? payload.subscription ?? payload.order) as
    | { entity?: RazorpayEntity }
    | undefined
  const entity = container?.entity
  if (!entity || typeof entity.id !== "string") return null
  return entity
}

export async function POST(request: Request) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    return json({ ok: false, error: "not_configured" }, 503)
  }

  let text: string
  try {
    text = await readRequestText(request, MAX_BODY_BYTES)
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return json({ ok: false, error: "payload_too_large" }, 413)
    }
    return json({ ok: false, error: "invalid_body" }, 400)
  }

  const signature = request.headers.get("x-razorpay-signature") ?? ""
  const expected = hmacSha256Hex(text, env.RAZORPAY_WEBHOOK_SECRET)
  const providedBuf = Buffer.from(signature)
  const expectedBuf = Buffer.from(expected)
  const validSignature =
    providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf)
  if (!validSignature) {
    return json({ ok: false, error: "invalid_signature" }, 401)
  }

  let body: Record<string, unknown>
  try {
    body = JSON.parse(text)
  } catch {
    return json({ ok: false, error: "invalid_body" }, 400)
  }

  const eventType = typeof body.event === "string" ? body.event : "unknown"
  const entity = extractEntity(body)
  const organizationId =
    typeof entity?.notes?.organizationId === "string" ? entity.notes.organizationId : null
  const status = EVENT_STATUS[eventType]

  if (!entity) {
    return json({ ok: true, applied: false, reason: "no_entity" }, 200)
  }

  const org = organizationId
    ? await prisma.organization.findUnique({ where: { id: organizationId } })
    : null

  const result = !status
    ? { applied: false as const, detail: `Unhandled event type: ${eventType}` }
    : !org
      ? { applied: false as const, detail: organizationId ? "Organization not found" : "No notes.organizationId on entity" }
      : { applied: true as const, detail: `subscriptionStatus -> ${status}` }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.billingWebhookEvent.create({
        data: {
          organizationId: org?.id ?? null,
          eventType,
          entityId: entity.id,
          status: result.applied ? "PROCESSED" : "IGNORED",
          detail: result.detail,
          rawPayload: body as Prisma.InputJsonValue,
        },
      })
      if (result.applied && org && status) {
        await tx.organization.update({ where: { id: org.id }, data: { subscriptionStatus: status } })
      }
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      // Same (provider, eventType, entityId) delivered again — Razorpay retries
      // on a slow/missing 200, so this is expected, not an error.
      return json({ ok: true, applied: false, reason: "duplicate_delivery" }, 200)
    }
    throw err
  }

  return json({ ok: true, applied: result.applied }, 200)
}
