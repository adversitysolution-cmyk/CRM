import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Workflow, ArrowUpRight } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { listPipelinesForOrg } from "@/lib/queries/pipelines"
import { listAllTemplates } from "@/lib/queries/pipeline-templates"
import { PipelineTabs } from "@/components/pipelines/pipeline-tabs"
import { CreatePipelineDialog } from "@/components/pipelines/create-pipeline-dialog"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Pipelines" }

export default async function PipelinesPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")

  const [pipelines, templates] = await Promise.all([listPipelinesForOrg(organization.id), listAllTemplates(organization.id)])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">Pipelines</h1>
          <p className="mt-1 text-xs sm:text-sm text-neutral-600">
            Build the stages your team actually works through — who can move a lead where, is up to you.
          </p>
        </div>
        <CreatePipelineDialog templates={templates} />
      </div>
      <PipelineTabs />

      {pipelines.length === 0 ? (
        <EmptyState icon={Workflow} title="No pipelines yet" description="Start from a ready-made template, or build your own stages from scratch." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pipelines.map((p) => (
            <Link
              key={p.id}
              href={`/dashboard/pipelines/${p.id}`}
              className="group flex flex-col gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs transition-all hover:border-neutral-300 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">{p.name}</p>
                </div>
                <ArrowUpRight className="size-3.5 shrink-0 text-neutral-300 transition-colors group-hover:text-neutral-600" />
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div>
                  <span className="block text-lg font-extrabold text-foreground tabular-nums">{p.stageCount}</span>
                  <span className="text-[10px] text-neutral-500">stages</span>
                </div>
                <div>
                  <span className="block text-lg font-extrabold text-foreground tabular-nums">{p.leadCount}</span>
                  <span className="text-[10px] text-neutral-500">leads</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
