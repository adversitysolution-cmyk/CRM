import Link from "next/link"
import type { Metadata } from "next"
import QRCode from "qrcode"
import { notFound, redirect } from "next/navigation"
import { ChevronLeft, Download } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { campaignPublicBase } from "@/lib/campaign-delivery"
import { listProductTypes } from "@/lib/queries/products"
import { addDays } from "@/lib/timezone"
import { CopyButton } from "@/components/copy-button"
import { ChannelForm } from "@/components/qr/channel-form"
import { DynamicQrForm } from "@/components/qr/dynamic-form"
import { TrendChart } from "@/components/dashboard/trend-chart"

export const metadata: Metadata = { title: "QR code" }

export default async function QrChannelPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { id } = await params
  const channel = await prisma.qrChannel.findFirst({ where: { id, organizationId: organization.id }, include: { scanDays: { orderBy: { day: "desc" } }, scanEvents: { orderBy: { scannedAt: "desc" }, take: 25 }, form: { select: { id: true, name: true, status: true } } } })
  if (!channel) notFound()
  const [types, outcomes] = channel.destinationUrl ? [[], []] : await Promise.all([
    listProductTypes(organization.id),
    prisma.productEnquiry.groupBy({ by: ["outcome"], where: { organizationId: organization.id, channelId: channel.id }, _count: { _all: true } }),
  ])
  const link = `${campaignPublicBase()}/q/${channel.code}`
  const [svg, png] = await Promise.all([
    QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0B1020", light: "#FFFFFF" } }),
    QRCode.toDataURL(link, { width: 1200, margin: 2, errorCorrectionLevel: "M" }),
  ])
  const total = channel.scanDays.reduce((sum, day) => sum + day.scans, 0)
  const today = new Date().toISOString().slice(0, 10)
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13))
  const byDay = new Map(channel.scanDays.map((day) => [day.day, day.scans]))
  const count = (outcome: string) => outcomes.find((row) => row.outcome === outcome)?._count._all ?? 0
  const enquiries = count("IN_STOCK") + count("OUT_OF_STOCK") + count("NOT_IN_CATALOGUE")
  const fileName = channel.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "qr-code"

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/dashboard/qr" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to QR codes</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{channel.name}</h1>
      </div>

      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <div className="mx-auto w-full max-w-[220px] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} aria-label={`QR code for ${channel.name}`} role="img" />
          <div className="flex flex-wrap justify-center gap-2">
            <a href={png} download={`${fileName}.png`} className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7D1EE] bg-white px-3 py-2 text-[11px] font-semibold hover:bg-[#ECF1FF]"><Download className="size-3.5" /> PNG</a>
            <a href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} download={`${fileName}.svg`} className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7D1EE] bg-white px-3 py-2 text-[11px] font-semibold hover:bg-[#ECF1FF]"><Download className="size-3.5" /> SVG</a>
          </div>
          <p className="break-all text-center text-[11px] text-neutral-500">{link}</p>
          <div className="flex justify-center gap-2">
            <CopyButton value={link} label="Copy link" className="rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold" />
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg border border-[#C7D1EE] bg-white px-3 py-1.5 text-[11px] font-semibold hover:bg-[#ECF1FF]">{channel.destinationUrl ? "Try the link" : "Try the form"}</a>
          </div>
          <p className="text-[11px] leading-relaxed text-neutral-500">The address never changes, so a printed poster keeps working even if you rename this or change the questions.</p>
        </section>

        <div className="space-y-6">
          <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-bold text-foreground">How it is doing</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(channel.destinationUrl ? [["Scans", total], ["Last 7 days", channel.scanDays.filter((day) => day.day >= addDays(today, -6)).reduce((sum, day) => sum + day.scans, 0)]] : [["Scans", total], ["Asked for something", enquiries], ["We had it", count("IN_STOCK")], ["Waiting or not stocked", count("OUT_OF_STOCK") + count("NOT_IN_CATALOGUE")]]).map(([label, value]) => (
                <div key={label as string} className="rounded-xl border border-[#E5EBFA] bg-[#F8FAFF] px-3 py-2.5"><p className="text-xl font-extrabold tabular-nums">{value}</p><p className="text-[11px] font-semibold text-neutral-500">{label}</p></div>
              ))}
            </div>
            <TrendChart id="scans" labelEvery={3} series={[{ name: "scans", color: "#1212C8", area: true, points: days.map((day) => ({ label: day.slice(5), value: byDay.get(day) ?? 0 })) }]} />
            <p className="text-[11px] text-neutral-500">Scans in the last 14 days. {channel.destinationUrl ? "Scan times are anonymous; a scan alone cannot identify a person." : "Only counts are kept, never who scanned."}</p>
            {!channel.destinationUrl && <Link href={`/dashboard/interested?channel=${channel.id}`} className="text-xs font-semibold text-brand hover:underline">See the people who asked through this QR code</Link>}
          </section>
          {channel.destinationUrl && <section className="space-y-2 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs"><h2 className="text-sm font-bold">Recent scans</h2><p className="text-xs text-neutral-500">Latest 25 scan times in your organization’s time zone. Visitors are anonymous.</p>{channel.scanEvents.length ? <ul className="divide-y text-xs">{channel.scanEvents.map((scan) => <li key={scan.id} className="py-2"><time dateTime={scan.scannedAt.toISOString()}>{scan.scannedAt.toLocaleString("en-IN", { timeZone: organization.timezone })}</time></li>)}</ul> : <p className="text-xs text-neutral-500">No scans yet.</p>}</section>}
          {channel.form && (
            <section className="space-y-1 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
              <h2 className="text-sm font-bold text-foreground">Opens your form: {channel.form.name}</h2>
              <p className="text-[11px] text-neutral-500">The questions, the look and where the answers go are set in the form builder. {channel.form.status === "PUBLISHED" ? "The form is published, so this QR code works." : "The form is not published yet, so people who scan this see “not open right now”."}</p>
              <Link href={`/dashboard/forms/${channel.form.id}`} className="inline-block text-xs font-semibold text-brand hover:underline">Edit the form</Link>
            </section>
          )}
          {channel.destinationUrl ? <DynamicQrForm initial={{ id: channel.id, name: channel.name, destinationUrl: channel.destinationUrl, status: channel.status }} /> : <ChannelForm formLinked={!!channel.form} initial={{ id: channel.id, name: channel.name, typeId: channel.typeId, intro: channel.intro, status: channel.status }} types={types} />}
        </div>
      </div>
    </div>
  )
}
