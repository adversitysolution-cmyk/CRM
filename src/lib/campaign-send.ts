import "server-only";
import { prisma } from "@/lib/db";
import { audienceSchema } from "@/lib/campaign-audience-schema";
import { queryCampaignAudience } from "@/lib/campaign-audience";
import { parseCampaignSettings } from "@/lib/campaign-settings";
import { composeCampaignEmail } from "@/lib/campaign-delivery";
import { sendMail } from "@/lib/mailer";

const MAX_RECIPIENTS = 10_000;

export async function prepareEmailCampaign(
  organizationId: string,
  timeZone: string,
  campaignId: string,
  scheduledAt?: Date,
) {
  return prisma.$transaction(
    async (tx) => {
      const campaign = await tx.campaign.findFirst({
        where: {
          id: campaignId,
          organizationId,
          channel: "EMAIL",
          status: "DRAFT",
        },
        include: { email: { include: { sender: true } } },
      });
      if (!campaign?.email)
        throw new Error("Editable email campaign not found");
      const email = campaign.email;
      if (!email.sender?.verifiedAt || !email.senderEmail)
        throw new Error("Choose a verified sender");
      if (!email.subject?.trim() || !email.html?.trim())
        throw new Error("Save the subject and design");
      const audience = audienceSchema.safeParse(email.audience);
      if (!audience.success) throw new Error("Save the recipient selection");
      const settings = parseCampaignSettings(email.settings);
      if (scheduledAt && scheduledAt <= new Date())
        throw new Error("Choose a future schedule time");
      if (
        settings.expiresAt &&
        new Date(settings.expiresAt) <= (scheduledAt ?? new Date())
      )
        throw new Error("Expiration must follow the send time");
      const snapshot = await queryCampaignAudience(
        organizationId,
        timeZone,
        audience.data,
        tx,
        MAX_RECIPIENTS + 1,
        true,
      );
      if (snapshot.eligible === 0)
        throw new Error("No eligible recipients match this selection");
      if (snapshot.eligible > MAX_RECIPIENTS)
        throw new Error(
          `Select ${MAX_RECIPIENTS.toLocaleString()} recipients or fewer per campaign`,
        );
      await tx.campaignRecipient.createMany({
        data: snapshot.recipients.map((row) => ({
          campaignId,
          leadId: row.id,
          email: row.email.trim(),
          emailNormalized: row.email.trim().toLowerCase(),
          name: row.name,
          sourceId: row.sourceId,
          sourceName: row.sourceName,
        })),
      });
      const changed = await tx.campaign.updateMany({
        where: { id: campaignId, status: "DRAFT" },
        data: {
          status: scheduledAt ? "SCHEDULED" : "SENDING",
          scheduledAt: scheduledAt ?? null,
          startedAt: scheduledAt ? null : new Date(),
        },
      });
      if (!changed.count) throw new Error("The campaign was already started");
      return { recipients: snapshot.eligible, scheduled: !!scheduledAt };
    },
    { timeout: 30_000 },
  );
}

async function finishCampaign(campaignId: string) {
  const remaining = await prisma.campaignRecipient.count({
    where: { campaignId, status: { in: ["PENDING", "QUEUED"] } },
  });
  if (remaining) return;
  const failed = await prisma.campaignRecipient.count({
    where: { campaignId, status: "FAILED" },
  });
  const skipped = await prisma.campaignRecipient.count({
    where: { campaignId, status: "SKIPPED" },
  });
  await prisma.campaign.updateMany({
    where: { id: campaignId, status: "SENDING" },
    data: {
      status: failed ? "FAILED" : skipped ? "COMPLETED" : "SENT",
      completedAt: new Date(),
    },
  });
}

export async function dispatchCampaignBatch(campaignId: string, max = 25) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, channel: "EMAIL", status: "SENDING" },
    include: { email: true },
  });
  if (!campaign?.email) return { sent: 0, failed: 0 };
  const settings = parseCampaignSettings(campaign.email.settings);
  const expired =
    !!settings.expiresAt && new Date(settings.expiresAt) <= new Date();
  if (expired) {
    await prisma.campaignRecipient.updateMany({
      where: { campaignId, status: "PENDING" },
      data: { status: "SKIPPED", lastError: "Campaign expired" },
    });
    await finishCampaign(campaignId);
    return { sent: 0, failed: 0 };
  }
  // A worker may die after SMTP accepts a message. Do not retry an unknown
  // outcome automatically, because that could send the same offer twice.
  await prisma.campaignRecipient.updateMany({
    where: {
      campaignId,
      status: "QUEUED",
      claimedAt: { lt: new Date(Date.now() - 10 * 60_000) },
    },
    data: {
      status: "FAILED",
      lastError: "Delivery outcome unknown; review before retrying",
    },
  });
  const pending = await prisma.campaignRecipient.findMany({
    where: { campaignId, status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: Math.min(Math.max(max, 1), 100),
  });
  const suppressions = await prisma.campaignSuppression.findMany({
    where: {
      organizationId: campaign.organizationId,
      emailNormalized: {
        in: pending.map((recipient) => recipient.emailNormalized),
      },
    },
    select: { emailNormalized: true },
  });
  const suppressed = new Set(suppressions.map((row) => row.emailNormalized));
  const unconfirmed = await prisma.emailConsent.findMany({
    where: {
      organizationId: campaign.organizationId,
      emailNormalized: {
        in: pending.map((recipient) => recipient.emailNormalized),
      },
      status: "UNSUBSCRIBED",
    },
    select: { emailNormalized: true },
  });
  for (const row of unconfirmed) suppressed.add(row.emailNormalized);
  let sent = 0,
    failed = 0;
  for (const recipient of pending) {
    if (suppressed.has(recipient.emailNormalized)) {
      await prisma.campaignRecipient.updateMany({
        where: { id: recipient.id, status: "PENDING" },
        data: {
          status: "SKIPPED",
          lastError:
            "Recipient unsubscribed or the address is blocked",
        },
      });
      continue;
    }
    const claim = await prisma.campaignRecipient.updateMany({
      where: {
        id: recipient.id,
        status: "PENDING",
        campaign: { status: "SENDING" },
      },
      data: {
        status: "QUEUED",
        claimedAt: new Date(),
        attempts: { increment: 1 },
      },
    });
    if (!claim.count) continue;
    const message = composeCampaignEmail(
      campaign.email,
      recipient,
      campaign.name,
    );
    const result = await sendMail({
      to: message.to,
      from: {
        name: campaign.email.senderName || campaign.name,
        address: campaign.email.senderEmail || "",
      },
      replyTo: campaign.email.replyToEmail ?? undefined,
      subject: campaign.email.subject!,
      html: message.html,
      text: message.text,
      headers: {
        "List-Unsubscribe": `<${message.unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    await prisma.$transaction(async (tx) => {
      await tx.campaignRecipient.update({
        where: { id: recipient.id },
        data: result.ok
          ? {
              status: "SENT",
              sentAt: new Date(),
              providerId: result.messageId ?? null,
              lastError: null,
            }
          : { status: "FAILED", lastError: result.message.slice(0, 500) },
      });
      await tx.campaignEvent.create({
        data: {
          recipientId: recipient.id,
          type: result.ok ? "SENT" : "FAILED",
          occurredAt: new Date(),
        },
      });
    });
    if (result.ok) sent++;
    else failed++;
  }
  await finishCampaign(campaignId);
  return { sent, failed };
}

export async function dispatchDueCampaigns() {
  const due = await prisma.campaign.findMany({
    where: {
      channel: "EMAIL",
      status: "SCHEDULED",
      scheduledAt: { lte: new Date() },
    },
    select: { id: true },
    take: 20,
  });
  for (const campaign of due)
    await prisma.campaign.updateMany({
      where: { id: campaign.id, status: "SCHEDULED" },
      data: { status: "SENDING", startedAt: new Date() },
    });
  const sending = await prisma.campaign.findMany({
    where: { channel: "EMAIL", status: "SENDING" },
    select: { id: true },
    take: 20,
  });
  const results = [];
  for (const campaign of sending)
    results.push({
      id: campaign.id,
      ...(await dispatchCampaignBatch(campaign.id)),
    });
  return results;
}
