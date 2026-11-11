import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { listProductTypes } from "@/lib/queries/products"
import { ChannelForm } from "@/components/qr/channel-form"
import { DynamicQrForm } from "@/components/qr/dynamic-form"

export const metadata: Metadata = { title: "New QR code" }

export default async function NewQrPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { type } = await searchParams
  const types = type === "form" ? await listProductTypes(organization.id) : []
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/dashboard/qr" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to QR codes</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">New QR code</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Make one for each place you will show it, so you can see which works best.</p>
      </div>
      {!type ? <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/dashboard/qr/new?type=form" className="rounded-2xl border border-[#DCE3F5] bg-white p-6 hover:border-brand"><h2 className="font-bold">Form</h2><p className="mt-2 text-sm text-neutral-600">Open the existing product enquiry form.</p></Link>
        <Link href="/dashboard/qr/new?type=dynamic" className="rounded-2xl border border-[#DCE3F5] bg-white p-6 hover:border-brand"><h2 className="font-bold">Dynamic link</h2><p className="mt-2 text-sm text-neutral-600">Open an HTTPS website or map. Change the destination later.</p></Link>
      </div> : type === "dynamic" ? <DynamicQrForm /> : type === "form" ? <ChannelForm initial={{ name: "", typeId: null, intro: "", status: "ACTIVE" }} types={types} /> : redirect("/dashboard/qr/new")}
    </div>
  )
}
