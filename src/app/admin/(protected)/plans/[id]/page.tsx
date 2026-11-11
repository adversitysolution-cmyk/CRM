import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { prisma } from "@/lib/db"
import { entitlementsFromVersion } from "@/lib/entitlements"
import { PlanEditor } from "@/components/admin/plan-editor"

export const metadata: Metadata = { title: "Edit plan" }

export default async function AdminPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const plan = await prisma.planDefinition.findUnique({
    where: { id },
    include: { versions: { orderBy: { version: "desc" }, include: { createdBy: { select: { name: true } } } } },
  })
  if (!plan || plan.versions.length === 0 || plan.archivedAt) notFound()
  const latest = plan.versions[0]
  const clients = await prisma.organization.findMany({ where: { planDefinitionId: id }, orderBy: { name: "asc" }, select: { id: true, name: true, planVersionId: true } })
  const versionOf = new Map(plan.versions.map((version) => [version.id, version.version]))
  const current = entitlementsFromVersion(plan, latest)

  return (
    <div className="space-y-6">
      <Link href="/admin/plans" className="inline-flex items-center gap-1 text-xs text-neutral-500 transition-colors hover:text-neutral-800"><ChevronLeft className="size-3.5" />All plans</Link>
      <PlanEditor
        plan={{ id: plan.id, name: plan.name, description: plan.description, isCustom: plan.isCustom, version: latest.version }}
        initial={{ priceMonthly: current.priceMonthly, features: current.features, limits: current.limits }}
        clients={clients.map((client) => ({ id: client.id, name: client.name, version: client.planVersionId ? (versionOf.get(client.planVersionId) ?? 0) : 0 }))}
        history={plan.versions.map((version) => ({ version: version.version, createdAt: version.createdAt.toISOString(), by: version.createdBy?.name ?? null, note: version.note, clients: clients.filter((client) => client.planVersionId === version.id).length }))}
      />
    </div>
  )
}
