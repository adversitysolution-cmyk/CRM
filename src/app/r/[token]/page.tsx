import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import { after } from "next/server"
import { prisma } from "@/lib/db"
import { formatINR } from "@/lib/currency"
import { formatDay } from "@/lib/after-sales-rules"
import { recordView } from "@/lib/tracked-links"
import { linkIsOpen } from "@/lib/link-rules"

export const dynamic = "force-dynamic"

async function load(token: string) {
  const link = await prisma.trackedLink.findUnique({
    where: { token },
    select: {
      kind: true,
      revokedAt: true,
      expiresAt: true,
      organization: { select: { id: true, name: true, timezone: true, reviewUrl: true, subscriptionStatus: true } },
      sale: { select: { productName: true, variantLabel: true, quantity: true, unitPrice: true, createdAt: true, warrantyUntil: true } },
    },
  })
  if (!link || link.kind !== "RECEIPT" || !link.sale || link.organization.subscriptionStatus === "SUSPENDED" || !linkIsOpen(link)) return null
  const account = await prisma.whatsAppAccount.findFirst({ where: { organizationId: link.organization.id, isTest: false, status: "CONNECTED" }, orderBy: { connectedAt: "asc" }, select: { displayPhone: true } })
  return { organization: link.organization, sale: link.sale, whatsappDigits: account?.displayPhone.replace(/\D/g, "") ?? null }
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const data = await load((await params).token)
  if (!data) return { title: "Not found", robots: { index: false, follow: false } }
  return { title: `Your purchase · ${data.organization.name}`, robots: { index: false, follow: false } }
}

/** A customer's receipt and warranty card. It is a record of the purchase, not a tax invoice. */
export default async function ReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const data = await load(token)
  if (!data) notFound()
  const userAgent = (await headers()).get("user-agent")
  after(() => recordView(token, userAgent))
  const { organization, sale, whatsappDigits } = data
  const zone = organization.timezone
  const price = sale.unitPrice === null ? null : Number(sale.unitPrice.toString())
  const expired = sale.warrantyUntil ? sale.warrantyUntil.getTime() < Date.now() : false
  const message = encodeURIComponent(`Hi, I bought ${sale.productName} and need some help.`)

  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-8 text-neutral-900">
      <div className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-[#DCE3F5] bg-white shadow-sm">
        <div className="space-y-5 p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{organization.name}</p>
          <h1 className="text-2xl font-extrabold tracking-tight">Thank you for your purchase</h1>
          <dl className="divide-y divide-[#EEF2FC] rounded-2xl border border-[#E5EBFA] text-sm">
            <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-neutral-500">Item</dt><dd className="text-right font-semibold">{sale.productName}{sale.variantLabel ? ` (${sale.variantLabel})` : ""}</dd></div>
            <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-neutral-500">Quantity</dt><dd className="font-semibold tabular-nums">{sale.quantity}</dd></div>
            {price !== null && <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-neutral-500">Price{sale.quantity > 1 ? " of each" : ""}</dt><dd className="font-semibold tabular-nums">{formatINR(price, { maximumFractionDigits: 2 })}</dd></div>}
            <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-neutral-500">Bought on</dt><dd className="font-semibold">{formatDay(sale.createdAt, zone)}</dd></div>
            <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-neutral-500">Warranty</dt><dd className={`text-right font-semibold ${expired ? "text-neutral-500" : "text-emerald-700"}`}>{sale.warrantyUntil ? `${expired ? "Ended" : "Until"} ${formatDay(sale.warrantyUntil, zone)}` : "Ask us about cover for this item"}</dd></div>
          </dl>
          <p className="text-[11px] leading-snug text-neutral-500">This is your receipt and warranty card from {organization.name}. Keep the link: it always shows these details.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {whatsappDigits && (
              <a href={`https://wa.me/${whatsappDigits}?text=${message}`} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#1DA851] px-4 text-sm font-semibold text-white hover:opacity-90">
                Message us on WhatsApp
              </a>
            )}
            {organization.reviewUrl && (
              <a href={organization.reviewUrl} rel="noopener noreferrer" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-[#C7D1EE] bg-white px-4 text-sm font-semibold hover:bg-[#ECF1FF]">
                Leave a review
              </a>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
