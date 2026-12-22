import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { validCampaignToken } from "@/lib/campaign-delivery";
import { checkScratchCard, describeDiscount } from "@/lib/scratch-card";
import { formatDayShort } from "@/lib/timezone";
import { ScratchReveal } from "@/components/scratch-cards/scratch-reveal";
import { ScratchFace } from "@/components/scratch-cards/scratch-face";
import { googleFontsHrefFor, resolveScratchDesign } from "@/lib/scratch-design";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your scratch card", robots: { index: false, follow: false } };

/** The customer's own scratch card: the discount they won under a scratch-off layer, the terms, and the card's honest current status. */
export default async function ScratchCardPage({ params, searchParams }: { params: Promise<{ cardId: string }>; searchParams: Promise<{ token?: string }> }) {
  const { cardId } = await params;
  const { token = "" } = await searchParams;
  if (!validCampaignToken("scratch-view", cardId, token)) notFound();
  const card = await prisma.scratchCard.findUnique({
    where: { id: cardId },
    include: { campaign: true, organization: { select: { name: true, timezone: true, subscriptionStatus: true } } },
  });
  if (!card || card.organization.subscriptionStatus === "SUSPENDED") notFound();
  if (!card.revealedAt) await prisma.scratchCard.updateMany({ where: { id: card.id, revealedAt: null }, data: { revealedAt: new Date() } });

  const tz = card.organization.timezone;
  const check = checkScratchCard({ card, campaign: card.campaign, now: new Date(), formatDay: (date) => formatDayShort(date, tz) });
  const canScratch = check.state === "valid";
  const showCode = card.status !== "VOID";
  const value = card.prizeValue !== null ? Number(card.prizeValue) : Number(card.campaign.discountValue);
  const won = describeDiscount({ discountType: card.campaign.discountType, discountValue: value });
  const design = resolveScratchDesign({ theme: card.campaign.theme, design: card.campaign.design, hasPhoto: !!card.campaign.backgroundFileId, hasLogo: !!card.campaign.logoFileId });

  return (
    <>
      <link rel="stylesheet" href={googleFontsHrefFor(design.fontKeys)} precedence="default" />
      <ScratchFace
        design={design}
        organizationName={card.organization.name}
        headline={card.campaign.headline}
        backgroundUrl={design.hasPhoto ? `/api/scratch/assets/${card.campaign.id}/background` : null}
        logoUrl={design.hasLogo ? `/api/scratch/assets/${card.campaign.id}/logo` : null}
      >
        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: design.colors.muted, fontFamily: design.fontFamilies.body }}>{card.campaign.name}</p>
        {showCode && canScratch ? (
          <ScratchReveal code={card.code} won={won} accent={design.colors.accent} prizeFont={design.fontFamilies.prize} codeFont={design.fontFamilies.code} />
        ) : (
          showCode && (
            <div className="rounded-2xl p-4 text-center" style={{ background: "rgba(0,0,0,0.04)" }}>
              <p className="text-xs font-semibold" style={{ color: design.colors.muted }}>You won</p>
              <p className="mt-1 text-2xl font-extrabold" style={{ color: design.colors.accent, fontFamily: design.fontFamilies.prize }}>{won}</p>
              <p className="mt-2 text-lg font-bold tracking-[0.2em] line-through decoration-2" style={{ color: design.colors.muted, fontFamily: design.fontFamilies.code }}>{card.code}</p>
            </div>
          )
        )}
        <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${canScratch ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
          {canScratch ? `This card is valid${card.campaign.endsAt ? `, until ${formatDayShort(card.campaign.endsAt, tz)}` : ""}.` : `${check.title}. ${check.detail}`}
        </p>
        <p className="text-sm" style={{ color: design.colors.muted, fontFamily: design.fontFamilies.body }}>
          This card is yours alone. It is tied to your mobile number, so it cannot be given to anyone else. Show this code at {card.organization.name} when you pay. It works once.
        </p>
        {card.campaign.terms && (
          <div className="border-t border-black/10 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: design.colors.muted, fontFamily: design.fontFamilies.terms }}>Terms</p>
            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed" style={{ color: design.colors.muted, fontFamily: design.fontFamilies.terms }}>{card.campaign.terms}</p>
          </div>
        )}
      </ScratchFace>
    </>
  );
}
