import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Plus, QrCode } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { addDays } from "@/lib/timezone"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "QR codes" }

export default async function QrListPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const channels = await prisma.qrChannel.findMany({
    where: { organizationId: organization.id },
    orderBy: { createdAt: "desc" },
    include: { scanDays: { select: { day: true, scans: true } }, _count: { select: { enquiries: true } } },
  })
  const weekStart = addDays(new Date().toISOString().slice(0, 10), -6)

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">QR codes</h1>
          <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Create a QR code for a form or a dynamic website link, then see how often it is scanned.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold shadow-2xs hover:bg-[#E9EFFF]"><Link href="/dashboard/interested">People who asked</Link></Button>
          <Button asChild className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-2xs hover:bg-brand-700"><Link href="/dashboard/qr/new"><Plus className="mr-1.5 size-4" /> New QR code</Link></Button>
        </div>
      </div>
      {channels.length === 0 ? (
        <EmptyState icon={QrCode} title="No QR codes yet" description="Make your first one. You will get a QR image to download and print, and a link to share." action={<Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700"><Link href="/dashboard/qr/new">Make a QR code</Link></Button>} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-2.5">Place</th><th className="px-4 py-2.5">Type</th><th className="px-4 py-2.5">Scans</th><th className="px-4 py-2.5">Last 7 days</th><th className="px-4 py-2.5">Asked</th><th className="px-4 py-2.5">Status</th></tr></thead>
            <tbody className="divide-y divide-[#EEF2FB]">
              {channels.map((channel) => (
                <tr key={channel.id} className="hover:bg-[#F8FAFF]">
                  <td className="px-4 py-3"><Link href={`/dashboard/qr/${channel.id}`} className="font-semibold text-foreground hover:underline">{channel.name}</Link></td>
                  <td className="px-4 py-3">{channel.destinationUrl ? "Dynamic link" : "Form"}</td>
                  <td className="px-4 py-3 tabular-nums">{channel.scanDays.reduce((sum, day) => sum + day.scans, 0)}</td>
                  <td className="px-4 py-3 tabular-nums">{channel.scanDays.filter((day) => day.day >= weekStart).reduce((sum, day) => sum + day.scans, 0)}</td>
                  <td className="px-4 py-3 tabular-nums">{channel._count.enquiries}</td>
                  <td className="px-4 py-3"><span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${channel.status === "ACTIVE" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>{channel.status === "ACTIVE" ? "Active" : "Paused"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
