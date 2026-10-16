import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { listProductTypes } from "@/lib/queries/products"
import { ChannelForm } from "@/components/qr/channel-form"

export const metadata: Metadata = { title: "New QR code" }

export default async function NewQrPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const types = await listProductTypes(organization.id)
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/dashboard/qr" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to QR codes</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">New QR code</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Make one for each place you will show it, so you can see which works best.</p>
      </div>
      <ChannelForm initial={{ name: "", typeId: null, intro: "", status: "ACTIVE" }} types={types} />
    </div>
  )
}
