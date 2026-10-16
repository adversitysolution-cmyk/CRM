import { applyEmailEvent, bearerMatches, emailEventsBodySchema } from "@/lib/email-events"

export const dynamic = "force-dynamic"

/**
 * Receives bounce / spam-complaint notices from your mail provider.
 * POST JSON { type: "bounce" | "complaint", messageId } or { events: [...] }
 * with `Authorization: Bearer $BOUNCE_WEBHOOK_SECRET` (16+ characters).
 */
export async function POST(request: Request) {
  if (!bearerMatches(request.headers.get("authorization"), process.env.BOUNCE_WEBHOOK_SECRET)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  }
  const raw = await request.text()
  if (raw.length > 200_000) return Response.json({ ok: false, error: "too_large" }, { status: 413 })
  let json: unknown
  try { json = JSON.parse(raw) } catch { return Response.json({ ok: false, error: "invalid_json" }, { status: 400 }) }
  const parsed = emailEventsBodySchema.safeParse(json)
  if (!parsed.success) return Response.json({ ok: false, error: "invalid_body" }, { status: 400 })
  let matched = 0
  for (const event of parsed.data) if (await applyEmailEvent(event)) matched++
  return Response.json({ ok: true, received: parsed.data.length, matched })
}
