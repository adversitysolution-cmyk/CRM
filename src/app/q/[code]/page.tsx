import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { loadCatalogue } from "@/lib/product-finder-service"
import { FinderForm } from "@/components/qr/finder-form"
import { validateQrDestination } from "@/lib/qr-destination"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Find a product", robots: { index: false, follow: false } }

/** What a QR code opens: a short form that tells people at once whether what they want is in stock. Counts the visit (never who). */
export default async function QrPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const channel = await prisma.qrChannel.findFirst({
    where: { code, organization: { subscriptionStatus: { not: "SUSPENDED" } } },
    select: { id: true, status: true, typeId: true, formId: true, destinationUrl: true, intro: true, organizationId: true, organization: { select: { name: true } }, form: { select: { status: true, deletedAt: true, source: { select: { active: true } } } } },
  })
  if (!channel) notFound()
  if (channel.status !== "ACTIVE") {
    return (
      <main className="min-h-screen bg-[#F5F8FF] px-4 py-10">
        <div className="mx-auto max-w-md rounded-3xl border border-[#DCE3F5] bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-bold text-[#243053]">{channel.organization.name}</p>
          <p className="mt-3 text-sm text-[#4B5575]">This page is not available right now. Please ask the store.</p>
        </div>
      </main>
    )
  }
  // Dynamic destinations are checked again at scan time in case an older stored value is invalid.
  const destination = channel.destinationUrl ? validateQrDestination(channel.destinationUrl) : null
  if (destination && !destination.ok) notFound()
  const today = new Date().toISOString().slice(0, 10)
  await prisma.$executeRaw(Prisma.sql`INSERT INTO "QrScanDay" ("channelId", "day", "scans") VALUES (${channel.id}, ${today}, 1) ON CONFLICT ("channelId", "day") DO UPDATE SET "scans" = "QrScanDay"."scans" + 1`)
  if (destination?.ok) {
    await prisma.qrScanEvent.create({ data: { channelId: channel.id } })
    redirect(destination.url)
  }
  // A QR code made for one of your forms opens that form (and remembers which QR code was scanned).
  if (channel.formId) {
    const open = channel.form && !channel.form.deletedAt && channel.form.status === "PUBLISHED" && channel.form.source.active
    if (open) redirect(`/f/${channel.formId}?qr=${encodeURIComponent(code)}`)
    return (
      <main className="min-h-screen bg-[#F5F8FF] px-4 py-10">
        <div className="mx-auto max-w-md rounded-3xl border border-[#DCE3F5] bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-bold text-[#243053]">{channel.organization.name}</p>
          <p className="mt-3 text-sm text-[#4B5575]">This form is not open right now. Please ask the store.</p>
        </div>
      </main>
    )
  }
  const catalogue = await loadCatalogue(channel.organizationId)
  const questionnaire = channel.typeId ? catalogue.questionnaire.filter((type) => type.id === channel.typeId) : catalogue.questionnaire

  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-8">
      <div className="mx-auto max-w-lg space-y-4">
        <p className="text-center text-sm font-bold text-[#243053]">{channel.organization.name}</p>
        <FinderForm code={code} organizationName={channel.organization.name} intro={channel.intro} questionnaire={questionnaire} />
      </div>
    </main>
  )
}
