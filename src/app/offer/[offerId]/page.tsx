import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/db"
import { checkOfferCode } from "@/lib/offer"
import { formatDayShort } from "@/lib/timezone"
import { CopyButton } from "@/components/copy-button"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Offer", robots: { index: false, follow: false } }

/**
 * The public page for a shared offer: what you get, the code, the terms, and whether it can be used right now. Anyone with the
 * link can open it, which is the point: it is what a poster, a message or a QR code points to. It shows nothing about customers.
 */
export default async function SharedOfferPage({ params }: { params: Promise<{ offerId: string }> }) {
  const { offerId } = await params
  const offer = await prisma.offer.findFirst({
    where: { id: offerId, codeType: "SHARED", status: { not: "ARCHIVED" }, organization: { subscriptionStatus: { not: "SUSPENDED" } } },
    include: { organization: { select: { name: true, timezone: true } } },
  })
  if (!offer?.sharedCode) notFound()
  const tz = offer.organization.timezone
  const used = offer.maxRedemptions === null ? 0 : await prisma.offerRedemption.count({ where: { offerId: offer.id } })
  const check = checkOfferCode({ code: { status: "ISSUED", redeemedAt: null }, offer, redeemedCount: used, now: new Date(), formatDay: (date) => formatDayShort(date, tz) })
  const products = offer.productIds.length ? await prisma.product.findMany({ where: { id: { in: offer.productIds }, organizationId: offer.organizationId, deletedAt: null }, select: { name: true } }) : []

  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-10">
      <div className="mx-auto max-w-lg space-y-5">
        <p className="text-center text-sm font-bold text-[#243053]">{offer.organization.name}</p>
        <div className="space-y-4 rounded-3xl border border-[#DCE3F5] bg-white p-6 shadow-[0_30px_70px_-40px_rgba(18,18,200,0.5)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7390]">{offer.name}</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0B1020]">{offer.benefit}</h1>
          <div className="space-y-2 rounded-2xl bg-[#F5F8FF] p-4 text-center">
            <p className="text-xs font-semibold text-[#6B7390]">Show this code to {offer.organization.name}</p>
            <p className="font-mono text-3xl font-bold tracking-[0.2em] text-[#1212C8]">{offer.sharedCode}</p>
            <CopyButton value={offer.sharedCode} label="Copy code" className="rounded-lg border-[#C7D1EE] bg-white text-xs font-semibold" />
          </div>
          <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${check.state === "valid" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
            {check.state === "valid" ? `This offer is on now.${offer.endsAt ? ` It ends on ${formatDayShort(offer.endsAt, tz)}.` : ""}` : `${check.title}. ${check.detail}`}
          </p>
          {products.length > 0 && <p className="text-sm text-[#4B5575]"><strong>Applies to:</strong> {products.map((product) => product.name).join(", ")}</p>}
          {offer.terms && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#6B7390]">Terms</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#4B5575]">{offer.terms}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
