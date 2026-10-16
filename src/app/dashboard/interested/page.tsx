import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { HeartHandshake, QrCode } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { maskEmail, maskPhone } from "@/lib/mask"
import { formatInZone } from "@/lib/timezone"
import { enquiryWhere } from "@/lib/queries/enquiries"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { EnquiryImportDialog } from "@/components/qr/enquiry-import-dialog"
import { EnquiryRowActions } from "@/components/qr/enquiry-row-actions"
import { InterestedFilters } from "@/components/qr/interested-filters"

export const metadata: Metadata = { title: "Interested people" }

const OUTCOME = {
  IN_STOCK: { label: "We had it", style: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  OUT_OF_STOCK: { label: "Waiting: out of stock", style: "border-amber-200 bg-amber-50 text-amber-800" },
  NOT_IN_CATALOGUE: { label: "We do not stock it", style: "border-neutral-200 bg-neutral-50 text-neutral-600" },
} as const

export default async function InterestedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const params = await searchParams
  const text = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : undefined)
  const filters = { outcome: text("outcome"), status: text("status"), channel: text("channel"), q: text("q")?.trim() || undefined }
  const where = enquiryWhere(organization.id, filters)
  const [rows, total, counts, channels] = await Promise.all([
    prisma.productEnquiry.findMany({ where, orderBy: { createdAt: "desc" }, take: 100, include: { channel: { select: { name: true } } } }),
    prisma.productEnquiry.count({ where }),
    prisma.productEnquiry.groupBy({ by: ["outcome"], where: { organizationId: organization.id, status: "OPEN" }, _count: { _all: true } }),
    prisma.qrChannel.findMany({ where: { organizationId: organization.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ])
  const formIds = [...new Set(rows.flatMap((row) => (row.formId ? [row.formId] : [])))]
  const formNames = new Map((formIds.length ? await prisma.leadForm.findMany({ where: { id: { in: formIds }, organizationId: organization.id }, select: { id: true, name: true } }) : []).map((form) => [form.id, form.name]))
  const count = (outcome: string) => counts.find((row) => row.outcome === outcome)?._count._all ?? 0
  const filtered = Object.values(filters).some(Boolean)

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Interested people</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">People who said what they want, mostly by scanning a QR code. They are not leads: they are not in your Leads list, have no pipeline, and are never called. Their job is to tell you what to buy, and to be told when it arrives.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold shadow-2xs hover:bg-[#E9EFFF]"><Link href="/dashboard/qr"><QrCode className="mr-1.5 size-4" /> QR codes</Link></Button>
          <EnquiryImportDialog />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {([["OUT_OF_STOCK", "waiting"], ["NOT_IN_CATALOGUE", "notstocked"], ["IN_STOCK", "had"]] as const).map(([key, filter]) => (
          <Link key={key} href={`/dashboard/interested?outcome=${filter}`} className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs transition-colors hover:border-brand/40">
            <p className="text-2xl font-extrabold tabular-nums">{count(key)}</p>
            <p className="text-xs font-semibold text-neutral-600">{OUTCOME[key].label}</p>
            <p className="text-[11px] text-neutral-400">Still open</p>
          </Link>
        ))}
      </div>

      <InterestedFilters channels={channels} />

      {rows.length === 0 ? (
        <EmptyState icon={HeartHandshake} title={filtered ? "Nobody matches" : "Nobody yet"} description={filtered ? "Try clearing the filters." : "When someone scans a QR code and asks for a product, they appear here. You can also import a list."} action={filtered ? <Button asChild variant="outline" className="rounded-xl border-[#C7D1EE]"><Link href="/dashboard/interested">Reset filters</Link></Button> : <Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700"><Link href="/dashboard/qr/new">Make a QR code</Link></Button>} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-2.5">When</th><th className="px-4 py-2.5">Person</th><th className="px-4 py-2.5">What they want</th><th className="px-4 py-2.5">Result</th><th className="px-4 py-2.5">From</th><th className="w-10 px-4 py-2.5" /></tr></thead>
              <tbody className="divide-y divide-[#EEF2FB]">
                {rows.map((row) => (
                  <tr key={row.id} className={row.status === "CLOSED" ? "bg-[#FAFBFE] text-neutral-400" : "hover:bg-[#F8FAFF]"}>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{formatInZone(row.createdAt, organization.timezone).split(",").slice(0, 2).join(",")}</td>
                    <td className="px-4 py-3"><span className="font-semibold text-foreground">{row.name ?? "No name"}</span><span className="block text-[11px] text-neutral-400">{[row.email ? maskEmail(row.email) : "", row.phone ? maskPhone(row.phone) : ""].filter(Boolean).join("  ·  ")}</span>{!row.consentEmail && <span className="block text-[10px] text-neutral-400">Not agreed to emails</span>}</td>
                    <td className="max-w-[280px] px-4 py-3 text-neutral-700">{row.wantText}{row.notes ? <span className="block text-[11px] text-neutral-400">{row.notes}</span> : null}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${OUTCOME[row.outcome].style}`}>{OUTCOME[row.outcome].label}</span>{row.productName && row.outcome !== "NOT_IN_CATALOGUE" ? <span className="mt-0.5 block text-[11px] text-neutral-500">{row.productName}</span> : null}{row.emailedAt ? <span className="mt-0.5 block text-[10px] text-emerald-700">Emailed {formatInZone(row.emailedAt, organization.timezone).split(",").slice(0, 2).join(",")}</span> : row.outcome === "IN_STOCK" && row.consentEmail && row.email && row.status === "OPEN" ? <span className="mt-0.5 block text-[10px] font-semibold text-amber-700">Not emailed yet</span> : null}</td>
                    <td className="px-4 py-3 text-neutral-600">{row.source === "QR" ? (row.channel?.name ?? "QR code") : row.source === "FORM" ? (row.formId ? (formNames.get(row.formId) ?? "A form") : "A form") : row.source === "IMPORT" ? "Imported" : "Added by hand"}</td>
                    <td className="px-4 py-3"><EnquiryRowActions id={row.id} name={row.name ?? row.email ?? "this person"} status={row.status} canEmail={Boolean(row.email) && row.consentEmail} emailed={Boolean(row.emailedAt)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-neutral-500">{total > rows.length ? `Showing the latest ${rows.length} of ${total}. Use the filters or Export to see all of them.` : `${total} ${total === 1 ? "person" : "people"}.`} Contact details are partly hidden here. The full list export has them.</p>
        </>
      )}
    </div>
  )
}
