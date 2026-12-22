import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { CampaignForm } from "@/components/scratch-cards/campaign-form"

export const metadata: Metadata = { title: "New scratch-card campaign" }

export default async function NewScratchCampaignPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const products = await prisma.product.findMany({ where: { organizationId: organization.id, deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true }, take: 300 })
  return (
    <div className="max-w-3xl space-y-6 pb-10">
      <div>
        <Link href="/dashboard/scratch-cards" className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:underline"><ChevronLeft className="size-4" /> Scratch cards</Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">New campaign</h1>
      </div>
      <CampaignForm products={products} initial={{ productId: null, tiers: [], name: "", headline: "Scratch to win", prize: "", terms: "", discountType: "PERCENT", discountMin: "", discountMax: "", theme: "CLASSIC", startsOn: "", endsOn: "", status: "ACTIVE" }} />
    </div>
  )
}
