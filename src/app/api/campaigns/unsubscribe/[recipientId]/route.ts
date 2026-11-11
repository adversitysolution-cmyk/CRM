import { prisma } from "@/lib/db";
import {
  campaignPublicBase,
  validCampaignToken,
} from "@/lib/campaign-delivery";
import { parseCampaignSettings } from "@/lib/campaign-settings";
import { escapeHtml } from "@/lib/html";

function page(title: string, body: string) {
  return new Response(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body style="font:16px/1.5 Arial,sans-serif;background:#faf8f5;color:#171717;margin:0;padding:40px 16px"><main style="max-width:460px;margin:auto;background:#fff;border:1px solid #e2dfd8;border-radius:18px;padding:30px"><h1 style="font-size:24px">${escapeHtml(title)}</h1>${body}</main></body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, private",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
      },
    },
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ recipientId: string }> },
) {
  const { recipientId } = await params;
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!validCampaignToken("unsubscribe", recipientId, token))
    return new Response("Not found", { status: 404 });
  return page(
    "Unsubscribe from campaign emails",
    `<p>Stop receiving marketing emails from this workspace.</p><form method="post" action="${campaignPublicBase()}/api/campaigns/unsubscribe/${encodeURIComponent(recipientId)}?token=${token}"><button style="background:#171717;color:white;border:0;border-radius:10px;padding:12px 18px;cursor:pointer">Confirm unsubscribe</button></form>`,
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ recipientId: string }> },
) {
  const { recipientId } = await params;
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!validCampaignToken("unsubscribe", recipientId, token))
    return new Response("Not found", { status: 404 });
  const recipient = await prisma.campaignRecipient.findUnique({
    where: { id: recipientId },
    include: { campaign: { include: { email: true } } },
  });
  if (!recipient?.campaign.email)
    return new Response("Not found", { status: 404 });
  await prisma.$transaction(async (tx) => {
    await tx.campaignSuppression.upsert({
      where: {
        organizationId_emailNormalized: {
          organizationId: recipient.campaign.organizationId,
          emailNormalized: recipient.emailNormalized,
        },
      },
      create: {
        organizationId: recipient.campaign.organizationId,
        emailNormalized: recipient.emailNormalized,
        reason: "UNSUBSCRIBED",
      },
      update: {},
    });
    await tx.emailConsent.upsert({
      where: {
        organizationId_emailNormalized: {
          organizationId: recipient.campaign.organizationId,
          emailNormalized: recipient.emailNormalized,
        },
      },
      create: {
        organizationId: recipient.campaign.organizationId,
        emailNormalized: recipient.emailNormalized,
        status: "UNSUBSCRIBED",
        confirmedAt: new Date(),
      },
      update: { status: "UNSUBSCRIBED", confirmedAt: new Date() },
    });
    await tx.campaignEvent.upsert({
      where: { providerEventId: `unsubscribe:${recipientId}` },
      create: {
        recipientId,
        type: "UNSUBSCRIBED",
        occurredAt: new Date(),
        providerEventId: `unsubscribe:${recipientId}`,
      },
      update: {},
    });
  });
  const settings = parseCampaignSettings(recipient.campaign.email.settings);
  if (settings.customUnsubscribeUrl)
    return Response.redirect(settings.customUnsubscribeUrl, 303);
  return page(
    "You are unsubscribed",
    "<p>You will no longer receive marketing emails from this workspace.</p>",
  );
}
