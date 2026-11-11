import Link from "next/link"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatDayShort, formatInZone } from "@/lib/timezone"
import { maskEmail, maskPhone } from "@/lib/mask"
import { suggestedSelection } from "@/lib/stock-alert"
import { alertKindKey, loadWaiting } from "@/lib/stock-alerts"
import { alertWhatsAppReady } from "@/lib/stock-alert-whatsapp-service"
import { resolveAlertValues } from "@/lib/stock-alert-whatsapp"
import { renderBody } from "@/lib/whatsapp/templates"
import { formatINR } from "@/lib/currency"
import { AlertReview } from "@/components/products/alert-review"
import { ApologyPanel } from "@/components/products/apology-panel"

export const metadata: Metadata = { title: "Stock alert" }

export default async function StockAlertPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, user, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { id } = await params
  const alert = await prisma.stockAlert.findFirst({
    where: { id, organizationId: organization.id },
    include: { recipients: { orderBy: { createdAt: "desc" }, take: 100 } },
  })
  if (!alert) notFound()
  const kindKey = alertKindKey(alert.kind)
  const priceDrop = alert.kind === "PRICE_DROP"
  const waiting = await loadWaiting(organization.id, alert.variantId, organization.timezone, kindKey)
  if (!waiting) notFound()
  // What someone reached on WhatsApp would read, with a sample name, so the owner sees it before sending.
  const whatsapp = await alertWhatsAppReady(organization.id, kindKey)
  const money = (value: number | null) => (value === null ? null : formatINR(value, { maximumFractionDigits: 0 }))
  const whatsappPreview = whatsapp
    ? renderBody(whatsapp.content, resolveAlertValues(whatsapp.content.variables ?? [], whatsapp.setup, { name: "Asha Kumar", company: organization.name, product: waiting.product.name, version: waiting.variant.label, price: money(waiting.variant.price), oldPrice: money(alert.oldPrice === null ? null : Number(alert.oldPrice)), link: "https://…/p/your-link" }))
    : null
  const closed = alert.status !== "OPEN"
  const title = `${waiting.product.name}${waiting.variant.label ? ` (${waiting.variant.label})` : ""}`
  const readyCount = waiting.people.filter((person) => person.state === "ready").length

  const soldOut = waiting.variant.stock === 0
  const [offers, apologised] = soldOut
    ? await Promise.all([
        prisma.offer.findMany({ where: { organizationId: organization.id, status: "ACTIVE", codeType: "PERSONAL" }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, benefit: true } }),
        prisma.offerCode.findMany({ where: { alertId: alert.id, source: "APOLOGY" }, select: { leadId: true } }),
      ])
    : [[], []]
  const apologisedIds = new Set(apologised.map((row) => row.leadId))

  const leadIds = waiting.people.filter((person) => !person.leadId.startsWith("enq:")).map((person) => person.leadId)
  const enquiryIds = waiting.people.filter((person) => person.leadId.startsWith("enq:")).map((person) => person.leadId.slice(4))
  const [leads, enquiryPeople] = await Promise.all([
    prisma.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true, phone: true, email: true } }),
    prisma.productEnquiry.findMany({ where: { id: { in: enquiryIds } }, select: { id: true, phone: true, email: true } }),
  ])
  const contact = new Map<string, string>([
    ...leads.map((lead) => [lead.id, [lead.phone ? maskPhone(lead.phone) : "", lead.email ? maskEmail(lead.email) : ""].filter(Boolean).join("  ·  ")] as const),
    ...enquiryPeople.map((person) => [`enq:${person.id}`, [person.phone ? maskPhone(person.phone) : "", person.email ? maskEmail(person.email) : ""].filter(Boolean).join("  ·  ")] as const),
  ])

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/products/alerts" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to stock alerts</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{title} {priceDrop ? "is now cheaper" : "is back in stock"}</h1>
        {priceDrop && alert.oldPrice !== null && alert.newPrice !== null && <p className="mt-1 text-xs font-semibold text-emerald-700">The price went from {money(Number(alert.oldPrice))} to {money(waiting.variant.price ?? Number(alert.newPrice))}.</p>}
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
          {waiting.variant.stock} in stock now · {waiting.people.length} {waiting.people.length === 1 ? "person asked" : "people asked"} about it · {readyCount} not told yet
          {closed ? " · This alert is closed" : ""}
        </p>
        {waiting.product.paused && !closed && <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">This product is paused, so nothing can be sent. Make it active again on the Products page to send this alert.</p>}
        {waiting.variant.stock === 0 && !closed && <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">It is out of stock again, so nothing can be sent. Add stock to send this alert.</p>}
      </div>

      <AlertReview
        alertId={alert.id}
        stock={waiting.variant.stock}
        closed={closed || waiting.variant.stock === 0 || waiting.product.paused}
        replyTo={user.email}
        suggested={closed ? [] : suggestedSelection(waiting.people, waiting.variant.stock)}
        people={waiting.people.map((person) => ({
          leadId: person.leadId,
          name: person.name,
          contact: contact.get(person.leadId) ?? "",
          wants: person.wants,
          since: formatDayShort(person.askedAt, organization.timezone),
          state: person.state,
          reason: person.reason,
          couldBuyElsewhere: person.couldBuyElsewhere,
          channel: person.whatsapp ? "WhatsApp" : person.email ? "Email" : null,
        }))}
        whatsappPreview={whatsappPreview}
        priceDrop={priceDrop}
      />

      {soldOut && (
        <ApologyPanel
          alertId={alert.id}
          productTitle={title}
          offers={offers}
          people={waiting.people
            .filter((person) => person.state !== "blocked" && !person.leadId.startsWith("enq:"))
            .map((person) => ({ leadId: person.leadId, name: person.name, contact: contact.get(person.leadId) ?? "", told: alert.recipients.some((row) => row.leadId === person.leadId && row.status === "SENT"), alreadyApologised: apologisedIds.has(person.leadId) }))}
        />
      )}

      {alert.recipients.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-foreground">Sent so far</h2>
          <div className="overflow-x-auto rounded-xl border border-[#E5EBFA]">
            <table className="w-full min-w-[480px] text-left text-xs">
              <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-3 py-2">Person</th><th className="px-3 py-2">How</th><th className="px-3 py-2">When</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Opened the link</th></tr></thead>
              <tbody className="divide-y divide-[#EEF2FB] bg-white">
                {alert.recipients.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2 font-semibold text-foreground">{row.name ?? (row.email ? maskEmail(row.email) : row.phone ? maskPhone(row.phone) : "Customer")}</td>
                    <td className="px-3 py-2 text-neutral-600">{row.channel === "WHATSAPP" ? "WhatsApp" : "Email"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-neutral-500">{formatInZone(row.sentAt ?? row.createdAt, organization.timezone)}</td>
                    <td className="px-3 py-2">{row.status === "SENT" ? <span className="text-emerald-700">Sent</span> : row.status === "FAILED" ? <span className="text-red-700" title={row.error ?? ""}>Not delivered</span> : <span className="text-neutral-500">Sending</span>}</td>
                    <td className="px-3 py-2 text-neutral-600">{row.clickedAt ? formatInZone(row.clickedAt, organization.timezone) : "Not yet"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
