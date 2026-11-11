import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { MoonStar } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { loadLivePlans } from "@/lib/journeys/plan-routing"
import { barrierLabel } from "@/lib/stock-alert-whatsapp"
import { formatWait } from "@/lib/lead-reply"
import { InactiveList } from "@/components/leads/inactive-list"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Inactive leads" }
export const dynamic = "force-dynamic"

const PAGE = 100

export default async function InactiveLeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const q = ((await searchParams).q as string | undefined)?.trim().slice(0, 100)
  const where = { organizationId: organization.id, dormantAt: { not: null }, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q } }] } : {}) }
  const [total, leads, plans] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({ where, orderBy: { dormantAt: "desc" }, take: PAGE, select: { id: true, name: true, email: true, phone: true, sourceName: true, barrier: true, dormantAt: true, receivedAt: true, lastContactedAt: true, lastEngagedAt: true, assignedTo: { select: { name: true } } } }),
    loadLivePlans(organization.id, "ANY"),
  ])
  const now = Date.now()
  return (
    <div className="max-w-5xl space-y-6 pb-10">
      <div className="flex flex-col gap-3 border-b border-[#DDE5F7] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500"><MoonStar className="size-4" /> Sales</div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Inactive leads</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">Leads nobody has been in touch with for a long time. They are set aside so they do not clutter anyone&apos;s day, and nothing is deleted. If the person writes, opens a link or is contacted, the lead comes back by itself. You can also bring them back yourself, and start a win-back plan.</p>
        </div>
        <form action="/dashboard/inactive" className="flex gap-2">
          <Input name="q" defaultValue={q ?? ""} placeholder="Search" aria-label="Search inactive leads" className="h-9 w-48 rounded-xl border-[#DCE3F5]" />
          <Button type="submit" variant="outline" className="h-9 rounded-xl text-xs font-semibold">Search</Button>
        </form>
      </div>
      <p className="text-xs font-medium text-neutral-500">{total.toLocaleString("en-IN")} inactive lead{total === 1 ? "" : "s"}{total > PAGE ? `, showing the ${PAGE} most recent` : ""}. {organization.dormantAfterDays > 0 ? `Leads are set aside after ${organization.dormantAfterDays} quiet days.` : <>Automatic setting aside is off. Turn it on in <Link href="/dashboard/settings" className="underline">Settings</Link>.</>}</p>
      <InactiveList
        plans={plans.filter((plan) => plan.planPurpose !== "AFTER_SALES").map((plan) => ({ id: plan.id, name: plan.name, kind: plan.planPurpose === "NURTURE" ? "nurture" : "follow-up" }))}
        rows={leads.map((lead) => {
          const last = Math.max(lead.receivedAt.getTime(), lead.lastContactedAt?.getTime() ?? 0, lead.lastEngagedAt?.getTime() ?? 0)
          return { id: lead.id, name: lead.name ?? "Unnamed lead", contact: [lead.phone, lead.email].filter(Boolean).join(" · "), source: lead.sourceName, owner: lead.assignedTo?.name ?? null, quietFor: formatWait(now - last), barrier: barrierLabel(lead.barrier) }
        })}
      />
    </div>
  )
}
