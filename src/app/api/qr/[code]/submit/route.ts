import { prisma } from "@/lib/db"
import { finderSubmissionSchema } from "@/lib/product-finder"
import { submitEnquiry } from "@/lib/product-finder-service"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { hasTrustedMutationOrigin, PayloadTooLargeError, readRequestText } from "@/lib/request-security"

const MAX_BODY_BYTES = 16 * 1024
const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } })

/** The QR form posts here. It is public, so it is rate limited, has a hidden trap field for bots, and only ever works on an active code. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!hasTrustedMutationOrigin(request, process.env.APP_URL)) return reply({ ok: false, message: "Invalid request." }, 403)
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ ok: false, message: "Invalid request." }, 415)
  const ip = getClientIp(request)
  if (!(await rateLimit(`qr-ip:${ip}`, 12, 60 * 60_000)).allowed) return reply({ ok: false, message: "Too many requests. Please try again later." }, 429)
  let body: unknown
  try {
    body = JSON.parse(await readRequestText(request, MAX_BODY_BYTES))
  } catch (error) {
    return reply({ ok: false, message: error instanceof PayloadTooLargeError ? "That is too long." : "Check your answers and try again." }, error instanceof PayloadTooLargeError ? 413 : 400)
  }
  // A filled trap field gets a normal-looking answer so simple bots learn nothing.
  if (body && typeof body === "object" && typeof (body as { website?: unknown }).website === "string" && (body as { website: string }).website) return reply({ ok: true, result: { outcome: "NOT_IN_CATALOGUE", matches: [] } }, 200)
  const parsed = finderSubmissionSchema.safeParse(body)
  if (!parsed.success) return reply({ ok: false, message: parsed.error.issues[0]?.message ?? "Check your answers and try again." }, 400)
  if (!(await rateLimit(`qr-email:${code}:${parsed.data.email}`, 4, 60 * 60_000)).allowed) return reply({ ok: false, message: "You have already sent this a few times. Please wait a while." }, 429)

  const channel = await prisma.qrChannel.findFirst({
    where: { code, status: "ACTIVE", organization: { subscriptionStatus: { not: "SUSPENDED" } } },
    select: { id: true, typeId: true, organization: { select: { id: true, name: true, timezone: true } } },
  })
  if (!channel) return reply({ ok: false, message: "This QR code is not active." }, 404)
  if (channel.typeId && parsed.data.typeId !== channel.typeId) return reply({ ok: false, message: "Please choose what you are looking for" }, 400)
  const outcome = await submitEnquiry({ channel, organization: channel.organization, input: parsed.data })
  return outcome.ok ? reply({ ok: true, result: outcome.result }, 200) : reply({ ok: false, message: outcome.message }, 400)
}
