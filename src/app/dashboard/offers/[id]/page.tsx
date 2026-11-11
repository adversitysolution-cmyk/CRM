import Link from "next/link"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatDateInZone, formatInZone } from "@/lib/timezone"
import { listProductsForPicker } from "@/lib/queries/interests"
import { OfferForm } from "@/components/offers/offer-form"
import { CopyButton } from "@/components/copy-button"
import { campaignPublicBase } from "@/lib/campaign-delivery"

export const metadata: Metadata = { title: "Offer" }

export default async function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { id } = await params
  const offer = await prisma.offer.findFirst({ where: { id, organizationId: organization.id, status: { not: "ARCHIVED" } } })
  if (!offer) notFound()
  const [products, codes, redemptions] = await Promise.all([
    listProductsForPicker(organization.id),
    prisma.offerCode.findMany({ where: { offerId: offer.id }, orderBy: { createdAt: "desc" }, take: 100, include: { lead: { select: { id: true, name: true, email: true } } } }),
    prisma.offerRedemption.findMany({ where: { offerId: offer.id }, orderBy: { createdAt: "desc" }, take: 100, include: { lead: { select: { id: true, name: true, email: true } } } }),
  ])
  const shared = offer.codeType === "SHARED"
  const publicLink = `${campaignPublicBase()}/offer/${offer.id}`
  const statusLabel = { ISSUED: "Not used yet", REDEEMED: "Used", VOID: "Cancelled" } as const

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/offers" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to offers</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{offer.name}</h1>
      </div>
      <OfferForm
        initial={{
          id: offer.id,
          name: offer.name,
          benefit: offer.benefit,
          terms: offer.terms,
          startsOn: offer.startsAt ? formatDateInZone(offer.startsAt, organization.timezone) : "",
          endsOn: offer.endsAt ? formatDateInZone(offer.endsAt, organization.timezone) : "",
          maxRedemptions: offer.maxRedemptions === null ? "" : String(offer.maxRedemptions),
          productIds: offer.productIds,
          status: offer.status === "PAUSED" ? "PAUSED" : "ACTIVE",
          codeType: offer.codeType,
          sharedCode: offer.sharedCode ?? "",
          oncePerCustomer: offer.oncePerCustomer,
        }}
        locked={codes.length + redemptions.length > 0}
        products={products.map((product) => ({ id: product.id, name: product.name }))}
      />
      {shared && (
        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <div>
            <h2 className="text-sm font-bold text-foreground">Share this offer</h2>
            <p className="text-[11px] text-neutral-500">Anyone with the code can use it. Put the link on a poster, a message or a QR code.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-xl bg-[#F5F8FF] px-4 py-2 font-mono text-xl font-bold tracking-widest text-brand">{offer.sharedCode}</span>
            <CopyButton value={offer.sharedCode ?? ""} label="Copy code" className="rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a href={publicLink} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-semibold text-brand underline">{publicLink}</a>
            <CopyButton value={publicLink} label="Copy link" className="rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold" />
          </div>
        </section>
      )}

      {shared ? (
        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-foreground">Times used ({redemptions.length}{offer.maxRedemptions !== null ? ` of ${offer.maxRedemptions}` : ""})</h2>
          {redemptions.length === 0 ? <p className="text-xs text-neutral-500">Not used yet. When someone shows the code, record the use under Check a code.</p> : (
            <div className="overflow-x-auto rounded-xl border border-[#E5EBFA]">
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Note</th></tr></thead>
                <tbody className="divide-y divide-[#EEF2FB] bg-white">
                  {redemptions.map((row) => (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-neutral-500">{formatInZone(row.createdAt, organization.timezone)}</td>
                      <td className="px-3 py-2">{row.lead ? <Link href={`/dashboard/calls/${row.lead.id}`} className="font-semibold hover:underline">{row.lead.name ?? row.lead.email ?? "Customer"}</Link> : <span className="text-neutral-400">Not recorded</span>}</td>
                      <td className="px-3 py-2 text-neutral-600">{row.note ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-foreground">Codes given ({codes.length})</h2>
        {codes.length === 0 ? <p className="text-xs text-neutral-500">No codes yet. Give this offer to a customer from their page, or send it as an apology from a stock alert.</p> : (
          <div className="overflow-x-auto rounded-xl border border-[#E5EBFA]">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-3 py-2">Code</th><th className="px-3 py-2">Given to</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Used on</th></tr></thead>
              <tbody className="divide-y divide-[#EEF2FB] bg-white">
                {codes.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2 font-mono font-semibold tracking-wide text-foreground">{row.code}</td>
                    <td className="px-3 py-2">{row.lead ? <Link href={`/dashboard/calls/${row.lead.id}`} className="font-semibold hover:underline">{row.lead.name ?? row.lead.email ?? "Customer"}</Link> : <span className="text-neutral-400">Not linked</span>}</td>
                    <td className="px-3 py-2"><span className={row.status === "REDEEMED" ? "font-semibold text-emerald-700" : row.status === "VOID" ? "text-neutral-400" : "text-neutral-700"}>{statusLabel[row.status]}</span></td>
                    <td className="whitespace-nowrap px-3 py-2 text-neutral-500">{row.redeemedAt ? formatInZone(row.redeemedAt, organization.timezone) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}
    </div>
  )
}
