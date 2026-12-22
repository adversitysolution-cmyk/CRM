import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { validCampaignToken } from "@/lib/campaign-delivery";
import { checkScratchCard, describeDiscount } from "@/lib/scratch-card";
import { formatDayShort } from "@/lib/timezone";
import { ScratchReveal } from "@/components/scratch-cards/scratch-reveal";
import { SCRATCH_THEMES } from "@/components/scratch-cards/scratch-theme";
import { Snowfall } from "@/components/scratch-cards/snowfall";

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
  const style = SCRATCH_THEMES[card.campaign.theme];

  return (
    <main className="relative min-h-screen px-4 py-10" style={{ background: style.pageBackground }}>
      {style.snow && <Snowfall />}
      <div className="relative mx-auto max-w-md space-y-5">
        <p className="text-center text-sm font-bold tracking-wide" style={{ color: style.bandText }}>{card.organization.name}</p>
        <section className="overflow-hidden rounded-3xl shadow-[0_30px_70px_-30px_rgba(0,0,0,0.6)]" style={{ background: style.card }}>
          <div className="px-6 py-5 text-center" style={{ background: style.band, color: style.bandText }}>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-90">{card.campaign.name}</p>
            <h1 className={`mt-1 text-2xl font-extrabold tracking-tight ${style.headingFont}`}>{card.campaign.headline}</h1>
          </div>
          <div className="space-y-5 p-6">
            {showCode && canScratch ? (
              <ScratchReveal code={card.code} won={won} accent={style.accent} />
            ) : (
              showCode && (
                <div className="rounded-2xl p-4 text-center" style={{ background: "rgba(0,0,0,0.04)" }}>
                  <p className="text-xs font-semibold" style={{ color: style.muted }}>You won</p>
                  <p className="mt-1 text-2xl font-extrabold" style={{ color: style.accent }}>{won}</p>
                  <p className="mt-2 font-mono text-lg font-bold tracking-[0.2em] line-through decoration-2" style={{ color: style.muted }}>{card.code}</p>
                </div>
              )
            )}

            <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${canScratch ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
              {canScratch ? `This card is valid${card.campaign.endsAt ? `, until ${formatDayShort(card.campaign.endsAt, tz)}` : ""}.` : `${check.title}. ${check.detail}`}
            </p>
            <p className="text-sm" style={{ color: style.muted }}>
              This card is yours alone. It is tied to your mobile number, so it cannot be given to anyone else. Show this code at {card.organization.name} when you pay. It works once.
            </p>
            {card.campaign.terms && (
              <div className="border-t border-black/10 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: style.muted }}>Terms</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed" style={{ color: style.muted }}>{card.campaign.terms}</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
