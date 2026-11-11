import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { MessageCircle } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { hasFeature } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { maskPhone } from "@/lib/mask"
import { formatInZone } from "@/lib/timezone"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { BlockContactButton } from "@/components/whatsapp/block-contact-button"

export const metadata: Metadata = { title: "WhatsApp conversations" }
export const dynamic = "force-dynamic"

export default async function WhatsAppConversationsPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const entitlements = entitlementsOf(organization)
  const included = hasFeature(entitlements, "WHATSAPP")

  const recent = await prisma.whatsAppMessage.findMany({ where: { organizationId: organization.id }, orderBy: { createdAt: "desc" }, take: 400, select: { contactPhone: true, contactName: true, direction: true, kind: true, body: true, templateName: true, status: true, createdAt: true, leadId: true } })
  const byPhone = new Map<string, (typeof recent)[number]>()
  for (const message of recent) if (!byPhone.has(message.contactPhone) && byPhone.size < 100) byPhone.set(message.contactPhone, message)
  const phones = [...byPhone.keys()]
  const [contacts, leads] = await Promise.all([
    phones.length ? prisma.whatsAppContact.findMany({ where: { organizationId: organization.id, phone: { in: phones } } }) : [],
    prisma.lead.findMany({ where: { id: { in: [...new Set([...byPhone.values()].flatMap((m) => (m.leadId ? [m.leadId] : [])))] } }, select: { id: true, name: true, assignedTo: { select: { name: true } }, sourceType: true } }),
  ])
  const contactOf = new Map(contacts.map((contact) => [contact.phone, contact]))
  const leadOf = new Map(leads.map((lead) => [lead.id, lead]))

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">WhatsApp conversations</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">Everyone who has chatted with your number. New people who write first become leads, waiting in your Leads list. Open a lead to read the full chat.</p>
        </div>
        <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold"><Link href="/dashboard/whatsapp/settings">Number and settings</Link></Button>
      </div>

      {!included && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">WhatsApp chat is not part of your plan ({entitlements.planName}). Ask LeadHub to add it.</p>}

      {byPhone.size === 0 ? (
        <EmptyState icon={MessageCircle} title="No conversations yet" description="When a customer messages your WhatsApp number, or your team writes to a lead, the chat appears here." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-2.5">Person</th><th className="px-4 py-2.5">Last message</th><th className="px-4 py-2.5">When</th><th className="px-4 py-2.5">Handled by</th><th className="px-4 py-2.5">Status</th><th className="w-24 px-4 py-2.5" /></tr></thead>
            <tbody className="divide-y divide-[#EEF2FB]">
              {[...byPhone.entries()].map(([phone, message]) => {
                const contact = contactOf.get(phone)
                const lead = message.leadId ? leadOf.get(message.leadId) : undefined
                const name = lead?.name ?? contact?.profileName ?? message.contactName ?? "Unknown"
                const preview = message.templateName ? `Template: ${message.templateName}` : (message.body ?? (message.kind === "TEXT" ? "" : `Sent a ${message.kind.toLowerCase()}`))
                return (
                  <tr key={phone} className="hover:bg-[#F8FAFF]">
                    <td className="px-4 py-3">
                      {lead ? <Link href={`/dashboard/calls/${lead.id}`} className="font-semibold text-foreground hover:underline">{name}</Link> : <span className="font-semibold text-foreground">{name}</span>}
                      <span className="block text-[11px] text-neutral-400">{maskPhone(phone)}</span>
                    </td>
                    <td className="max-w-[300px] truncate px-4 py-3 text-neutral-700"><span className="mr-1 text-neutral-400">{message.direction === "INBOUND" ? "They:" : "We:"}</span>{preview}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{formatInZone(message.createdAt, organization.timezone).split(",").slice(0, 2).join(",")}</td>
                    <td className="px-4 py-3 text-neutral-600">{lead?.assignedTo?.name ?? (lead ? "Not assigned" : "—")}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {lead?.sourceType === "WHATSAPP" && <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Started the chat</span>}
                        {contact?.notOnWhatsAppAt && <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">Not on WhatsApp</span>}
                        {contact?.blockedAt && <span className="rounded-md border border-neutral-300 bg-neutral-100 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700">Blocked</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right"><BlockContactButton phone={phone} blocked={Boolean(contact?.blockedAt)} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
