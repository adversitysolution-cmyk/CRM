import { prisma } from "@/lib/db";
import { campaignToken } from "@/lib/campaign-delivery";
import { ingestNormalizedLeads } from "@/lib/ingest";
import { isPhone, normalizePhone } from "@/lib/normalize";
import { issueScratchCard } from "@/lib/scratch-cards";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { hasTrustedMutationOrigin, PayloadTooLargeError, readRequestText } from "@/lib/request-security";

const MAX_BODY_BYTES = 8 * 1024;
const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * The customer signs up on the campaign's own scratch-card page. This is the only place a scratch card is given out: a normal lead form
 * or a walk-in link never gives one. The customer gets a card for the campaign they came through, once per phone number.
 */
export async function POST(request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  if (!hasTrustedMutationOrigin(request, process.env.APP_URL)) return reply({ ok: false, message: "Invalid request." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ ok: false, message: "Invalid request." }, 415);
  const ip = getClientIp(request);
  if (!(await rateLimit(`scratch-join:${ip}`, 10, 60 * 60_000)).allowed) return reply({ ok: false, message: "Too many tries. Please wait a while." }, 429);
  let body: unknown;
  try {
    body = JSON.parse(await readRequestText(request, MAX_BODY_BYTES));
  } catch (error) {
    return reply({ ok: false, message: error instanceof PayloadTooLargeError ? "That is too long." : "Check your details and try again." }, error instanceof PayloadTooLargeError ? 413 : 400);
  }
  const input = (body ?? {}) as { name?: unknown; phone?: unknown; email?: unknown; website?: unknown };
  // A filled trap field gets a normal-looking answer so simple bots learn nothing.
  if (typeof input.website === "string" && input.website) return reply({ ok: true, url: null }, 200);
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  if (!name) return reply({ ok: false, field: "name", message: "Enter your name." }, 422);
  if (!isPhone(phone)) return reply({ ok: false, field: "phone", message: "Enter a valid mobile number." }, 422);
  const normalizedPhone = normalizePhone(phone);

  const campaign = await prisma.scratchCardCampaign.findFirst({
    where: { id: campaignId, status: "ACTIVE", productId: null, tiers: { none: {} }, organization: { subscriptionStatus: { not: "SUSPENDED" } } },
    select: { id: true, name: true, organizationId: true, organization: { select: { timezone: true } }, startsAt: true, endsAt: true },
  });
  const now = new Date();
  if (!campaign || (campaign.startsAt && campaign.startsAt > now) || (campaign.endsAt && campaign.endsAt < now))
    return reply({ ok: false, message: "This offer is not available right now." }, 404);

  // A customer already in the company's list is reused, so the same person is not listed twice.
  let leadId = (await prisma.lead.findFirst({ where: { organizationId: campaign.organizationId, phone: normalizedPhone }, orderBy: { receivedAt: "asc" }, select: { id: true } }))?.id ?? null;
  if (!leadId) {
    const email = typeof input.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) ? input.email.trim().toLowerCase() : null;
    const result = await ingestNormalizedLeads({
      organizationId: campaign.organizationId,
      source: { type: "FORM", name: "Scratch card", id: null },
      leads: [{ externalId: null, name, email, phone: normalizedPhone, data: { scratch_campaign: campaign.name } }],
    });
    leadId = result.ids[0] ?? null;
  }
  if (!leadId) return reply({ ok: false, message: "We could not save your details. Please try again." }, 500);

  const card = await issueScratchCard({ organizationId: campaign.organizationId, leadId, phone: normalizedPhone, campaignId: campaign.id }).catch((error) => {
    console.error("scratch_card_issue_failed", error);
    return null;
  });
  if (!card) return reply({ ok: false, message: "We could not make your card. Please try again." }, 500);
  return reply({ ok: true, url: `/sc/${card.id}?token=${campaignToken("scratch-view", card.id)}` }, 201);
}
