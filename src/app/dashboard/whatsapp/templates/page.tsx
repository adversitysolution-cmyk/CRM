import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { FileText, Plus } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatLimit, hasFeature, limitOf } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { formatInZone } from "@/lib/timezone"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { TemplateList } from "@/components/whatsapp/template-list"
import type { TemplateContent } from "@/lib/whatsapp/templates"

export const metadata: Metadata = { title: "WhatsApp templates" }
export const dynamic = "force-dynamic"

export default async function TemplatesPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const entitlements = entitlementsOf(organization)
  const included = hasFeature(entitlements, "WA_CAMPAIGNS")
  const [account, rows] = await Promise.all([
    prisma.whatsAppAccount.findFirst({ where: { organizationId: organization.id }, orderBy: { connectedAt: "asc" }, select: { id: true } }),
    prisma.whatsAppTemplate.findMany({ where: { organizationId: organization.id }, orderBy: [{ status: "asc" }, { updatedAt: "desc" }] }),
  ])
  const limit = limitOf(entitlements, "waTemplates")

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">WhatsApp templates</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">Messages Meta has approved in advance. Your team uses them to start a chat with someone who has not written to you in the last 24 hours.</p>
        </div>
        {included && account && <Button asChild className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"><Link href="/dashboard/whatsapp/templates/new"><Plus className="mr-1.5 size-4" /> New template</Link></Button>}
      </div>

      {!included && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">WhatsApp templates are not part of your plan ({entitlements.planName}). Ask LeadHub to add them.</p>}
      {included && !account && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Connect a WhatsApp number first. See WhatsApp, then Settings.</p>}

      {included && account && (
        rows.length === 0 ? (
          <EmptyState icon={FileText} title="No templates yet" description="Create your first template, or press Refresh from Meta to bring in the ones you already have." action={<div className="flex gap-2"><Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700"><Link href="/dashboard/whatsapp/templates/new">New template</Link></Button></div>} />
        ) : null
      )}
      {included && account && (
        <TemplateList
          limitText={`${rows.length} of ${formatLimit(limit)} used`}
          rows={rows.map((row) => ({ id: row.id, name: row.name, language: row.language, category: row.category, status: row.status, reason: row.rejectedReason, content: row.content as unknown as TemplateContent, madeHere: row.madeHere, submittedAt: formatInZone(row.submittedAt, organization.timezone).split(",").slice(0, 2).join(",") }))}
        />
      )}
    </div>
  )
}
