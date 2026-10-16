import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/db"
import { campaignPublicBase, campaignToken, validCampaignToken } from "@/lib/campaign-delivery"
import { checkOfferCode } from "@/lib/offer"
import { formatDayShort } from "@/lib/timezone"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Your offer", robots: { index: false, follow: false } }

/** The page a customer opens from their offer email: what they get, the terms, and their own code, with its honest current status. */
export default async function OfferClaimPage({ params, searchParams }: { params: Promise<{ codeId: string }>; searchParams: Promise<{ token?: string }> }) {
  const { codeId } = await params
  const { token = "" } = await searchParams
  if (!validCampaignToken("offer-view", codeId, token)) notFound()
  const row = await prisma.offerCode.findUnique({
    where: { id: codeId },
    include: { offer: true, organization: { select: { name: true, timezone: true, subscriptionStatus: true } } },
  })
  if (!row || row.organization.subscriptionStatus === "SUSPENDED") notFound()
  if (!row.viewedAt) await prisma.offerCode.updateMany({ where: { id: row.id, viewedAt: null }, data: { viewedAt: new Date() } })

  const tz = row.organization.timezone
  const redeemedCount = row.offer.maxRedemptions === null ? 0 : await prisma.offerCode.count({ where: { offerId: row.offerId, status: "REDEEMED" } })
  const check = checkOfferCode({ code: row, offer: row.offer, redeemedCount, now: new Date(), formatDay: (date) => formatDayShort(date, tz) })
  const products = row.offer.productIds.length ? await prisma.product.findMany({ where: { id: { in: row.offer.productIds }, organizationId: row.organizationId, deletedAt: null }, select: { name: true } }) : []
  const base = campaignPublicBase()

  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-10">
      <div className="mx-auto max-w-lg space-y-5">
        <p className="text-center text-sm font-bold text-[#243053]">{row.organization.name}</p>
        <div className="space-y-4 rounded-3xl border border-[#DCE3F5] bg-white p-6 shadow-[0_30px_70px_-40px_rgba(18,18,200,0.5)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7390]">{row.offer.name}</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0B1020]">{row.offer.benefit}</h1>
          <div className="rounded-2xl bg-[#F5F8FF] p-4 text-center">
            <p className="text-xs font-semibold text-[#6B7390]">Your personal code</p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-[0.2em] text-[#1212C8]">{row.code}</p>
          </div>
          <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${check.state === "valid" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
            {check.state === "valid" ? `This code is valid. ${row.offer.endsAt ? `It ends on ${formatDayShort(row.offer.endsAt, tz)}.` : ""}` : `${check.title}. ${check.detail}`}
          </p>
          <p className="text-sm text-[#4B5575]">Show this code to {row.organization.name} to use it. It works once, and only for you.</p>
          {products.length > 0 && <p className="text-sm text-[#4B5575]"><strong>Applies to:</strong> {products.map((product) => product.name).join(", ")}</p>}
          {row.offer.terms && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#6B7390]">Terms</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#4B5575]">{row.offer.terms}</p>
            </div>
          )}
        </div>
        <p className="text-center text-xs text-[#6B7390]">
          <a className="underline" href={`${base}/api/offers/unsubscribe/${row.id}?token=${campaignToken("offer-unsub", row.id)}`}>Unsubscribe</a>
        </p>
      </div>
    </main>
  )
}
