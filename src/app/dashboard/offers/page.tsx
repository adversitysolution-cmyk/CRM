import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Plus, ScanSearch, Ticket } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatDayShort } from "@/lib/timezone"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { OfferRowActions } from "@/components/offers/offer-row-actions"

export const metadata: Metadata = { title: "Offers" }

export default async function OffersPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const offers = await prisma.offer.findMany({
    where: { organizationId: organization.id, status: { not: "ARCHIVED" } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { codes: { select: { status: true } }, _count: { select: { redemptions: true } } },
  })
  const now = new Date()

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Offers</h1>
          <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Give customers something to make up for a sold-out item, or to thank them. Each person gets their own code that works once.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold shadow-2xs hover:bg-[#E9EFFF]"><Link href="/dashboard/offers/check"><ScanSearch className="mr-1.5 size-4" /> Check a code</Link></Button>
          <Button asChild className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-2xs hover:bg-brand-700"><Link href="/dashboard/offers/new"><Plus className="mr-1.5 size-4" /> Create offer</Link></Button>
        </div>
      </div>

      {offers.length === 0 ? (
        <EmptyState icon={Ticket} title="No offers yet" description="Create an offer, then give it to a customer from their page, or send it as an apology when something sells out." action={<Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700"><Link href="/dashboard/offers/new">Create your first offer</Link></Button>} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-2.5">Offer</th><th className="px-4 py-2.5">Valid</th><th className="px-4 py-2.5">Given</th><th className="px-4 py-2.5">Used</th><th className="px-4 py-2.5">Status</th><th className="w-10 px-4 py-2.5" /></tr></thead>
            <tbody className="divide-y divide-[#EEF2FB]">
              {offers.map((offer) => {
                const expired = offer.endsAt !== null && offer.endsAt < now
                const shared = offer.codeType === "SHARED"
                const used = shared ? offer._count.redemptions : offer.codes.filter((code) => code.status === "REDEEMED").length
                return (
                  <tr key={offer.id} className="hover:bg-[#F8FAFF]">
                    <td className="px-4 py-3"><Link href={`/dashboard/offers/${offer.id}`} className="font-semibold text-foreground hover:underline">{offer.name}</Link><span className="block text-[11px] text-neutral-500">{offer.benefit}</span>{shared && offer.sharedCode ? <span className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-[#F5F8FF] px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-brand">Shared: {offer.sharedCode}</span> : null}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-600">{offer.startsAt || offer.endsAt ? `${offer.startsAt ? formatDayShort(offer.startsAt, organization.timezone) : "Now"} to ${offer.endsAt ? formatDayShort(offer.endsAt, organization.timezone) : "no end"}` : "No dates"}</td>
                    <td className="px-4 py-3 tabular-nums">{shared ? <span className="text-neutral-400">One code</span> : offer.codes.length}</td>
                    <td className="px-4 py-3 tabular-nums">{used}{offer.maxRedemptions !== null ? <span className="text-neutral-400"> / {offer.maxRedemptions}</span> : null}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${expired ? "border-neutral-200 bg-neutral-50 text-neutral-500" : offer.status === "ACTIVE" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>{expired ? "Ended" : offer.status === "ACTIVE" ? "Active" : "Paused"}</span></td>
                    <td className="px-4 py-3"><OfferRowActions id={offer.id} name={offer.name} status={offer.status === "PAUSED" ? "PAUSED" : "ACTIVE"} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
