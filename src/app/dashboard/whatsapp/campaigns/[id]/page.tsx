import Link from "next/link"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { maskPhone } from "@/lib/mask"
import { formatInZone } from "@/lib/timezone"
import { CAMPAIGN_STATUS_LABEL, SKIP_LABEL, type CampaignView, type SkipReason } from "@/lib/whatsapp/campaign-rules"
import { renderBody, type TemplateContent } from "@/lib/whatsapp/templates"
import { CampaignControls } from "@/components/whatsapp/campaign-controls"

export const metadata: Metadata = { title: "WhatsApp campaign" }
export const dynamic = "force-dynamic"

const FILTERS = ["ALL", "SENT", "FAILED", "SKIPPED", "PENDING"] as const
const REC_STYLE: Record<string, string> = { SENT: "text-emerald-700", FAILED: "text-red-700", SKIPPED: "text-neutral-500", PENDING: "text-amber-700", SENDING: "text-amber-700" }

export default async function WhatsAppCampaignReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { id } = await params
  const query = await searchParams
  const filter = typeof query.show === "string" && (FILTERS as readonly string[]).includes(query.show) ? query.show : "ALL"
  const campaign = await prisma.whatsAppCampaign.findFirst({ where: { id, organizationId: organization.id } })
  if (!campaign) notFound()
  const snapshot = campaign.templateSnapshot as unknown as { name: string; language: string; category: string; content: TemplateContent }

  const [byStatus, byMessage, billed, rows] = await Promise.all([
    prisma.whatsAppCampaignRecipient.groupBy({ by: ["status"], where: { campaignId: id }, _count: { _all: true } }),
    prisma.$queryRaw<{ status: string; n: number }[]>`SELECT m."status"::text AS status, count(*)::int AS n FROM "WhatsAppCampaignRecipient" r JOIN "WhatsAppMessage" m ON m."id" = r."messageId" WHERE r."campaignId" = ${id} AND r."status" = 'SENT' GROUP BY m."status"`,
    prisma.$queryRaw<{ category: string | null; n: number }[]>`SELECT m."pricingCategory" AS category, count(*)::int AS n FROM "WhatsAppCampaignRecipient" r JOIN "WhatsAppMessage" m ON m."id" = r."messageId" WHERE r."campaignId" = ${id} AND m."billable" = true GROUP BY m."pricingCategory"`,
    prisma.whatsAppCampaignRecipient.findMany({ where: { campaignId: id, ...(filter === "ALL" ? {} : filter === "PENDING" ? { status: { in: ["PENDING", "SENDING"] } } : { status: filter as "SENT" | "FAILED" | "SKIPPED" }) }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 200, include: { message: { select: { status: true, errorMessage: true } } } }),
  ])
  const count = (status: string) => byStatus.find((row) => row.status === status)?._count._all ?? 0
  const messageCount = (status: string) => byMessage.find((row) => row.status === status)?.n ?? 0
  const sent = count("SENT")
  const delivered = messageCount("DELIVERED") + messageCount("READ")
  const read = messageCount("READ")
  const failed = count("FAILED")
  const waiting = count("PENDING") + count("SENDING")
  const total = campaign.totalRecipients
  const status = CAMPAIGN_STATUS_LABEL[campaign.status as CampaignView]
  const pct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 100))
  const when = (date: Date | null) => (date ? formatInZone(date, organization.timezone) : "—")
  const sample = renderBody(snapshot.content, Object.fromEntries(snapshot.content.variables.map((variable) => [variable.index, variable.example || `{{${variable.index}}}`])))

  return (
    <div className="space-y-6">
      <Link href="/dashboard/whatsapp/campaigns" className="inline-flex items-center gap-1 text-xs text-neutral-500 transition-colors hover:text-neutral-800"><ChevronLeft className="size-3.5" />All campaigns</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-2xl font-extrabold tracking-tight text-foreground">{campaign.name}</h1><span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${status.style}`}>{status.label}</span></div>
          <p className="mt-1 text-xs text-neutral-600">Template <span className="font-mono">{snapshot.name}</span> · {campaign.status === "SCHEDULED" ? `starts ${when(campaign.scheduledAt)}` : `started ${when(campaign.startedAt)}`}{campaign.completedAt ? ` · finished ${when(campaign.completedAt)}` : ""}</p>
        </div>
        <CampaignControls id={campaign.id} status={campaign.status} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "People", value: total, note: `${campaign.skippedCount.toLocaleString("en-IN")} left out` },
          { label: "Sent", value: sent, note: `${pct(sent)}% of people` },
          { label: "Delivered", value: delivered, note: sent ? `${Math.round((delivered / sent) * 100)}% of sent` : "—" },
          { label: "Read", value: read, note: delivered ? `${Math.round((read / delivered) * 100)}% of delivered` : "—" },
          { label: "Failed", value: failed, note: waiting ? `${waiting.toLocaleString("en-IN")} still to send` : "none waiting" },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-[#DCE3F5] bg-white p-4"><p className="text-2xl font-extrabold text-foreground">{card.value.toLocaleString("en-IN")}</p><p className="text-xs font-semibold text-neutral-700">{card.label}</p><p className="text-[11px] text-neutral-500">{card.note}</p></div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">People</h2>
            <div className="flex flex-wrap gap-1">{FILTERS.map((item) => <Link key={item} href={item === "ALL" ? `/dashboard/whatsapp/campaigns/${id}` : `/dashboard/whatsapp/campaigns/${id}?show=${item}`} className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${filter === item ? "bg-brand text-white" : "bg-[#F1F5FF] text-neutral-600 hover:bg-[#E5ECFF]"}`}>{item === "ALL" ? "Everyone" : item === "SENT" ? "Sent" : item === "FAILED" ? "Failed" : item === "SKIPPED" ? "Left out" : "Waiting"}</Link>)}</div>
          </div>
          {rows.length === 0 ? <p className="mt-4 text-xs text-neutral-500">Nobody here.</p> : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="py-2 pr-3">Person</th><th className="pr-3">Result</th><th className="pr-3">Detail</th></tr></thead>
                <tbody className="divide-y divide-[#EEF2FB]">
                  {rows.map((row) => {
                    const label = row.status === "SENT" ? (row.message?.status === "READ" ? "Read" : row.message?.status === "DELIVERED" ? "Delivered" : row.message?.status === "FAILED" ? "Failed after sending" : "Sent") : row.status === "SKIPPED" ? "Left out" : row.status === "FAILED" ? "Failed" : "Waiting"
                    const detail = row.status === "SKIPPED" ? (SKIP_LABEL[row.reason as SkipReason] ?? row.reason) : (row.message?.errorMessage ?? row.reason)
                    return (
                      <tr key={row.id}>
                        <td className="py-2 pr-3"><span className="font-semibold text-foreground">{row.name ?? "No name"}</span><span className="block text-[11px] text-neutral-400">{maskPhone(row.phone)}</span></td>
                        <td className={`pr-3 font-semibold ${REC_STYLE[row.status] ?? ""}`}>{label}</td>
                        <td className="pr-3 text-neutral-600">{detail ?? ""}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {total + campaign.skippedCount > 200 && <p className="mt-2 text-[11px] text-neutral-400">Showing the first 200 for this view.</p>}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
            <h2 className="text-sm font-bold">The message</h2>
            <div className="mt-3 rounded-xl bg-[#E9EEFB] p-2.5"><div className="rounded-xl rounded-bl-md bg-white p-2.5 text-xs">{snapshot.content.header && <p className="mb-1 font-bold">{snapshot.content.header}</p>}<p className="whitespace-pre-wrap break-words">{sample}</p>{snapshot.content.footer && <p className="mt-1 text-[10px] text-neutral-500">{snapshot.content.footer}</p>}</div></div>
          </div>
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 text-xs">
            <h2 className="text-sm font-bold">Cost</h2>
            <p className="mt-2 flex justify-between"><span className="text-neutral-600">Estimated before sending</span><span className="font-bold">{campaign.estimatedCost === null ? "—" : `₹${Number(campaign.estimatedCost).toLocaleString("en-IN")}`}</span></p>
            {billed.length > 0 && <div className="mt-2 border-t border-[#EEF2FB] pt-2"><p className="mb-1 text-neutral-500">Meta billed these as</p>{billed.map((row) => <p key={row.category ?? "x"} className="flex justify-between"><span className="capitalize text-neutral-700">{row.category ?? "other"}</span><span className="font-semibold">{row.n.toLocaleString("en-IN")}</span></p>)}</div>}
            <p className="mt-2 text-[11px] text-neutral-500">Meta bills the real amount to your own Meta account, so check it there for the exact figure.</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
