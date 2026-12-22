import Link from "next/link"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatINR } from "@/lib/currency"
import { maskPhone } from "@/lib/mask"
import { formatDateInZone } from "@/lib/timezone"
import QRCode from "qrcode"
import { CampaignForm, CampaignStatusControls } from "@/components/scratch-cards/campaign-form"
import { CopyLink } from "@/components/walk-ins/walk-in-controls"
import { WhatsAppShareLink } from "@/components/share/whatsapp-share-link"
import { campaignPublicBase } from "@/lib/campaign-delivery"

export const metadata: Metadata = { title: "Scratch-card campaign" }
export const dynamic = "force-dynamic"

export default async function ScratchCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { id } = await params
  const campaign = await prisma.scratchCardCampaign.findFirst({ where: { id, organizationId: organization.id }, include: { tiers: { orderBy: { position: "asc" } } } })
  const products = await prisma.product.findMany({ where: { organizationId: organization.id, deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true }, take: 300 })
  if (!campaign) notFound()
  const cards = await prisma.scratchCard.findMany({
    where: { campaignId: campaign.id },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { lead: { select: { id: true, name: true, phone: true } } },
  })
  const tz = organization.timezone
  const joinUrl = `${campaignPublicBase()}/scratch/${campaign.id}`;
  const qrDataUrl = campaign.status === "ACTIVE" ? await QRCode.toDataURL(joinUrl, { width: 320, margin: 2, errorCorrectionLevel: "M" }) : null;
  const tzDay = (date: Date | null) => (date ? formatDateInZone(date, tz) : null)

  return (
    <div className="max-w-4xl space-y-8 pb-10">
      <div>
        <Link href="/dashboard/scratch-cards" className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:underline"><ChevronLeft className="size-4" /> Scratch cards</Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">{campaign.name}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2"><CampaignStatusControls campaignId={campaign.id} status={campaign.status} /><Link href={`/dashboard/scratch-cards/${campaign.id}/design`} className="inline-flex h-9 items-center rounded-lg border border-[#C7D1EE] bg-white px-3 text-xs font-semibold hover:bg-[#F5F8FF]">Design the card</Link></div>
      </div>

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold text-foreground">Sign-up link and QR</h2>
        <p className="text-xs text-neutral-600">Put this QR in the shop, or send the link to a customer. Only people who sign up here get a scratch card. Walk-in and lead forms never give one.</p>
        {campaign.status === "ACTIVE" ? (
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrDataUrl ?? undefined} alt="QR code for the scratch-card sign-up" width={160} height={160} className="size-40 rounded-lg border border-[#E5EBFA]" />
            <div className="min-w-0 space-y-2">
              <p className="break-all text-[11px] text-neutral-500">{joinUrl}</p>
              <CopyLink link={joinUrl} />
              <WhatsAppShareLink text={`Hi, ${organization.name} is giving a scratch card to new customers. Get yours here: ${joinUrl}`} />
            </div>
          </div>
        ) : (
          <p className="text-xs text-amber-900">This campaign is not active, so its sign-up link is off. Make it active to share it.</p>
        )}
      </section>

      <CampaignForm
        products={products}
        initial={{
          id: campaign.id,
          productId: campaign.productId,
          tiers: campaign.tiers.map((tier) => ({ budgetMin: String(Number(tier.budgetMin)), budgetMax: String(Number(tier.budgetMax)), discountMin: String(Number(tier.discountMin)), discountMax: String(Number(tier.discountMax)) })),
          name: campaign.name,
          headline: campaign.headline,
          prize: campaign.prize,
          terms: campaign.terms,
          discountType: campaign.discountType,
          discountMin: String(Number(campaign.discountMin ?? campaign.discountValue)),
          discountMax: String(Number(campaign.discountMax ?? campaign.discountValue)),
          theme: campaign.theme,
          startsOn: campaign.startsAt ? (tzDay(campaign.startsAt) ?? "") : "",
          endsOn: campaign.endsAt ? (tzDay(campaign.endsAt) ?? "") : "",
          status: campaign.status === "ARCHIVED" ? "PAUSED" : campaign.status,
        }}
      />

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-foreground">Cards given (latest 200)</h2>
        {cards.length === 0 ? (
          <p className="text-xs text-neutral-500">No cards yet. A card is given when a new customer registers with a phone number while this campaign is active.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5EBFA] text-[11px] uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Customer</th>
                  <th className="px-4 py-2.5 font-semibold">Code</th>
                  <th className="px-4 py-2.5 font-semibold">Given</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Used</th>
                  <th className="px-4 py-2.5 font-semibold">Discount</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((card) => (
                  <tr key={card.id} className="border-b border-[#F0F3FB] last:border-0">
                    <td className="px-4 py-2.5"><span className="font-semibold text-foreground">{card.lead?.name ?? "Customer"}</span><span className="block text-[11px] text-neutral-500">{card.lead?.phone ? maskPhone(card.lead.phone) : maskPhone(card.phoneKey)}</span></td>
                    <td className="px-4 py-2.5 font-mono font-semibold tracking-wider">{card.code}</td>
                    <td className="px-4 py-2.5 text-neutral-600">{formatDateInZone(card.createdAt, tz)}</td>
                    <td className="px-4 py-2.5">{card.status === "REDEEMED" ? "Used" : card.status === "VOID" ? "Cancelled" : "Not used"}</td>
                    <td className="px-4 py-2.5 text-neutral-600">{card.redeemedAt ? formatDateInZone(card.redeemedAt, tz) : "—"}</td>
                    <td className="px-4 py-2.5">{card.discountAmount ? formatINR(Number(card.discountAmount), { maximumFractionDigits: 0 }) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
