import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { CampaignForm } from "@/components/scratch-cards/campaign-form"

export const metadata: Metadata = { title: "New scratch-card campaign" }

export default async function NewScratchCampaignPage() {
  const { membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  return (
    <div className="max-w-3xl space-y-6 pb-10">
      <div>
        <Link href="/dashboard/scratch-cards" className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:underline"><ChevronLeft className="size-4" /> Scratch cards</Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">New campaign</h1>
      </div>
      <CampaignForm initial={{ name: "", headline: "Scratch to win", prize: "", terms: "", discountType: "PERCENT", discountMin: "", discountMax: "", theme: "CLASSIC", startsOn: "", endsOn: "", status: "ACTIVE" }} />
    </div>
  )
}
