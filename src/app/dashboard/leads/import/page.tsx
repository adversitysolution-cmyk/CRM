import Link from "next/link"
import { redirect } from "next/navigation"
import type { Metadata } from "next"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatInZone } from "@/lib/timezone"
import { listCustomFields } from "@/lib/queries/custom-fields"
import { listPipelinesForOrg } from "@/lib/queries/pipelines"
import { getAssignableMembersForOrg } from "@/lib/queries/calls"
import { LeadImportWizard } from "@/components/leads/lead-import-wizard"
import { RecentImports } from "@/components/leads/recent-imports"

export const metadata: Metadata = { title: "Import customers" }

export default async function ImportLeadsPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")

  const [fields, pipelines, members, imports] = await Promise.all([
    listCustomFields(organization.id, "LEAD"),
    listPipelinesForOrg(organization.id),
    getAssignableMembersForOrg(organization.id, ["TELECALLER", "MEMBER"]),
    prisma.leadImport.findMany({ where: { organizationId: organization.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ])

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/leads" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground">
          <ChevronLeft className="size-3.5" /> Back to leads
        </Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Import customers</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Bring in a list from Excel, CSV or Google Sheets. Nothing is added until you review it.</p>
      </div>
      <LeadImportWizard
        fields={fields}
        pipelines={pipelines.map((pipeline) => ({ id: pipeline.id, name: pipeline.name }))}
        assignees={members.map((member) => ({ id: member.userId, name: member.user.name, title: member.title }))}
      />
      <RecentImports
        imports={imports.map((item) => ({
          id: item.id,
          fileName: item.fileName,
          whenLabel: formatInZone(item.createdAt, organization.timezone),
          status: item.status,
          created: item.createdCount,
          skipped: item.skippedCount,
          invalid: item.invalidCount,
          removed: item.removedCount,
        }))}
      />
    </div>
  )
}
