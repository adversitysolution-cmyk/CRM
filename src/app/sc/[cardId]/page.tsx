import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/db"
import { validCampaignToken } from "@/lib/campaign-delivery"
import { checkScratchCard, describeDiscount } from "@/lib/scratch-card"
import { formatDayShort } from "@/lib/timezone"
import { ScratchReveal } from "@/components/scratch-cards/scratch-reveal"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Your scratch card", robots: { index: false, follow: false } }

/** The customer's own scratch card: the reward under a scratch-off layer, the terms, and the card's honest current status. */
export default async function ScratchCardPage({ params, searchParams }: { params: Promise<{ cardId: string }>; searchParams: Promise<{ token?: string }> }) {
  const { cardId } = await params
  const { token = "" } = await searchParams
  if (!validCampaignToken("scratch-view", cardId, token)) notFound()
  const card = await prisma.scratchCard.findUnique({
    where: { id: cardId },
    include: { campaign: true, organization: { select: { name: true, timezone: true, subscriptionStatus: true } } },
  })
  if (!card || card.organization.subscriptionStatus === "SUSPENDED") notFound()
  if (!card.revealedAt) await prisma.scratchCard.updateMany({ where: { id: card.id, revealedAt: null }, data: { revealedAt: new Date() } })

  const tz = card.organization.timezone
  const check = checkScratchCard({ card, campaign: card.campaign, now: new Date(), formatDay: (date) => formatDayShort(date, tz) })
  const canScratch = check.state === "valid"
  const showCode = card.status !== "VOID"

  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-10">
      <div className="mx-auto max-w-lg space-y-5">
        <p className="text-center text-sm font-bold text-[#243053]">{card.organization.name}</p>
        <div className="space-y-5 rounded-3xl border border-[#DCE3F5] bg-white p-6 shadow-[0_30px_70px_-40px_rgba(18,18,200,0.5)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7390]">{card.campaign.name}</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0B1020]">{card.campaign.headline}</h1>
          <p className="text-base font-semibold text-[#1212C8]">{card.campaign.prize}</p>

          {canScratch && showCode ? (
            <ScratchReveal code={card.code} />
          ) : (
            showCode && (
              <div className="rounded-2xl bg-[#F5F8FF] p-4 text-center">
                <p className="text-xs font-semibold text-[#6B7390]">Your code</p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-[0.2em] text-[#6B7390] line-through decoration-2">{card.code}</p>
              </div>
            )
          )}

          <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${canScratch ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
            {canScratch ? `This card is valid. It gives ${describeDiscount({ discountType: card.campaign.discountType, discountValue: Number(card.campaign.discountValue) })}${card.campaign.endsAt ? `, until ${formatDayShort(card.campaign.endsAt, tz)}` : ""}.` : `${check.title}. ${check.detail}`}
          </p>
          <p className="text-sm text-[#4B5575]">
            This card is yours alone. It is tied to your phone number, so it cannot be given to anyone else. Show this code at {card.organization.name} when you pay. It works once.
          </p>
          {card.campaign.terms && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#6B7390]">Terms</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#4B5575]">{card.campaign.terms}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
