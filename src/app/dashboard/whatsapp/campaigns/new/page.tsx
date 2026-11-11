import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { hasFeature } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { gaps } from "@/lib/setup-gate"
import { SetupRequired } from "@/components/setup/setup-required"
import { CampaignComposer } from "@/components/whatsapp/campaign-composer"
import type { TemplateCategory, TemplateContent } from "@/lib/whatsapp/templates"
import { numberFor } from "@/lib/whatsapp/routing-service"

export const metadata: Metadata = { title: "New WhatsApp campaign" }
export const dynamic = "force-dynamic"

export default async function NewWhatsAppCampaignPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  if (!hasFeature(entitlementsOf(organization), "WA_CAMPAIGNS")) redirect("/dashboard/whatsapp/campaigns")
  const account = await numberFor(organization.id, "CAMPAIGN")
  if (!account) {
    const missing = (await gaps(organization)).whatsapp
    if (missing) return <SetupRequired redirect={missing} title="Connect WhatsApp first" />
    redirect("/dashboard/whatsapp/campaigns")
  }
  const [templates, sources, stages] = await Promise.all([
    prisma.whatsAppTemplate.findMany({ where: { organizationId: organization.id, account: { wabaId: account.wabaId }, status: "APPROVED" }, orderBy: [{ name: "asc" }, { language: "asc" }] }),
    prisma.leadSource.findMany({ where: { organizationId: organization.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.pipelineStage.findMany({ where: { pipeline: { organizationId: organization.id } }, orderBy: [{ pipeline: { name: "asc" } }, { position: "asc" }], select: { id: true, name: true, pipeline: { select: { name: true } } } }),
  ])
  return (
    <div className="space-y-5">
      <Link href="/dashboard/whatsapp/campaigns" className="inline-flex items-center gap-1 text-xs text-neutral-500 transition-colors hover:text-neutral-800"><ChevronLeft className="size-3.5" />All campaigns</Link>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">New WhatsApp campaign</h1>
        <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">Send one approved template to a group of people. You see exactly who gets it, who is left out and why, and what it should cost, before anything is sent.</p>
      </div>
      {templates.length === 0 ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">You have no approved templates yet. Create one under <Link href="/dashboard/whatsapp/templates" className="font-semibold underline">Templates</Link> and come back once Meta approves it.</p>
      ) : (
        <CampaignComposer
          templates={templates.filter((row) => !(row.content as unknown as TemplateContent).unsupported).map((row) => ({ id: row.id, name: row.name, language: row.language, category: row.category as TemplateCategory, content: row.content as unknown as TemplateContent }))}
          sources={sources}
          stages={stages.map((stage) => ({ id: stage.id, name: stage.name, pipeline: stage.pipeline.name }))}
          timezone={organization.timezone}
        />
      )}
    </div>
  )
}
