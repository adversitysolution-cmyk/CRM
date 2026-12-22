import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ScratchJoinForm } from "@/components/scratch-cards/scratch-join-form";
import { describeDiscount, campaignRange } from "@/lib/scratch-card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Get your scratch card", robots: { index: false, follow: false } };

/** The page a customer opens to get their own scratch card. Shown only while the campaign is active and the company is not suspended. */
export default async function ScratchJoinPage({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  const campaign = await prisma.scratchCardCampaign.findFirst({
    where: { id: campaignId, status: "ACTIVE", productId: null, tiers: { none: {} }, organization: { subscriptionStatus: { not: "SUSPENDED" } } },
    include: { organization: { select: { name: true } } },
  });
  if (!campaign) notFound();
  const now = new Date();
  const open = (!campaign.startsAt || campaign.startsAt <= now) && (!campaign.endsAt || campaign.endsAt >= now);
  const range = campaignRange({ discountValue: Number(campaign.discountValue), discountMin: campaign.discountMin === null ? null : Number(campaign.discountMin), discountMax: campaign.discountMax === null ? null : Number(campaign.discountMax) });
  const low = describeDiscount({ discountType: campaign.discountType, discountValue: range.min });
  const high = describeDiscount({ discountType: campaign.discountType, discountValue: range.max });

  return (
    <ScratchJoinForm
      campaignId={campaign.id}
      organizationName={campaign.organization.name}
      headline={campaign.headline}
      prize={campaign.prize}
      range={`${low} to ${high}`}
      terms={campaign.terms}
      theme={campaign.theme}
      open={open}
    />
  );
}
