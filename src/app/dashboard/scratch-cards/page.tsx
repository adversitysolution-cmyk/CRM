import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Gift, Plus } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatINR } from "@/lib/currency"
import { campaignRange, describeDiscount } from "@/lib/scratch-card"
import { formatDayShort } from "@/lib/timezone"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Scratch cards" }
export const dynamic = "force-dynamic"

function rangeText(campaign: { discountType: "PERCENT" | "AMOUNT"; discountValue: { toString(): string }; discountMin: { toString(): string } | null; discountMax: { toString(): string } | null }) {
  const range = campaignRange({ discountValue: Number(campaign.discountValue), discountMin: campaign.discountMin === null ? null : Number(campaign.discountMin), discountMax: campaign.discountMax === null ? null : Number(campaign.discountMax) })
  const low = describeDiscount({ discountType: campaign.discountType, discountValue: range.min })
  const high = describeDiscount({ discountType: campaign.discountType, discountValue: range.max })
  return range.min === range.max ? low : `${low} to ${high}`
}

export default async function ScratchCardsPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const [campaigns, totals] = await Promise.all([
    prisma.scratchCardCampaign.findMany({ where: { organizationId: organization.id, status: { not: "ARCHIVED" } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.scratchCard.groupBy({ by: ["campaignId", "status"], where: { organizationId: organization.id }, _count: { _all: true }, _sum: { discountAmount: true } }),
  ])
  const stats = new Map<string, { issued: number; redeemed: number; given: number }>()
  for (const row of totals) {
    const entry = stats.get(row.campaignId) ?? { issued: 0, redeemed: 0, given: 0 }
    entry.issued += row._count._all
    if (row.status === "REDEEMED") {
      entry.redeemed += row._count._all
      entry.given += Number(row._sum.discountAmount ?? 0)
    }
    stats.set(row.campaignId, entry)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Scratch cards</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">
            A new customer who registers with their phone number gets a scratch card from the active campaign. At billing, they can use the card or its code, for that customer only.
          </p>
        </div>
        <Button asChild className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-2xs hover:bg-brand-700"><Link href="/dashboard/scratch-cards/new"><Plus className="mr-1.5 size-4" /> New campaign</Link></Button>
      </div>

      {campaigns.length === 0 ? (
        <EmptyState icon={Gift} title="No scratch-card campaigns yet" description="Create a campaign to start giving a scratch card to every new customer who registers." action={<Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700"><Link href="/dashboard/scratch-cards/new">Create your first campaign</Link></Button>} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {campaigns.map((campaign) => {
            const entry = stats.get(campaign.id) ?? { issued: 0, redeemed: 0, given: 0 }
            const badge = campaign.status === "ACTIVE" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"
            return (
              <li key={campaign.id}>
                <Link href={`/dashboard/scratch-cards/${campaign.id}`} className="block rounded-2xl border border-[#DCE3F5] bg-white p-5 transition hover:border-[#9AA9E8]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">{campaign.name}</p>
                      <p className="truncate text-xs text-neutral-600">{campaign.headline} · {campaign.prize}</p>
                    </div>
                    <span className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold ${badge}`}>{campaign.status === "ACTIVE" ? "Active" : "Paused"}</span>
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
                    <div><dt className="text-[11px] text-neutral-500">Cards given</dt><dd className="text-lg font-bold text-foreground">{entry.issued}</dd></div>
                    <div><dt className="text-[11px] text-neutral-500">Used</dt><dd className="text-lg font-bold text-foreground">{entry.redeemed}</dd></div>
                    <div><dt className="text-[11px] text-neutral-500">Discount given</dt><dd className="text-lg font-bold text-foreground">{formatINR(entry.given, { maximumFractionDigits: 0 })}</dd></div>
                  </dl>
                  <p className="mt-3 text-[11px] text-neutral-500">
                    {rangeText(campaign)}
                    {campaign.endsAt ? ` · ends ${formatDayShort(campaign.endsAt, organization.timezone)}` : ""}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
