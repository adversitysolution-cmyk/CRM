import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Workflow, ArrowUpRight } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { listPipelinesForOrg } from "@/lib/queries/pipelines"
import { CreatePipelineDialog } from "@/components/pipelines/create-pipeline-dialog"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Pipelines" }

export default async function PipelinesPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")

  const pipelines = await listPipelinesForOrg(organization.id)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Pipelines</h1>
          <p className="mt-1 text-xs sm:text-sm text-neutral-600">
            Build the stages your team actually works through — who can move a lead where, is up to you.
          </p>
        </div>
        <CreatePipelineDialog />
      </div>

      {pipelines.length === 0 ? (
        <EmptyState icon={Workflow} title="No pipelines yet" description="Create one to define your own stages." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pipelines.map((p) => (
            <Link
              key={p.id}
              href={`/dashboard/pipelines/${p.id}`}
              className="group flex flex-col gap-3 rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs transition-all hover:border-neutral-300 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-neutral-900">{p.name}</p>
                  {p.isDefault && (
                    <span className="mt-1 inline-block rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
                      Default
                    </span>
                  )}
                </div>
                <ArrowUpRight className="size-3.5 shrink-0 text-neutral-300 transition-colors group-hover:text-neutral-600" />
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div>
                  <span className="block text-lg font-extrabold text-neutral-900 tabular-nums">{p.stageCount}</span>
                  <span className="text-[10px] text-neutral-500">stages</span>
                </div>
                <div>
                  <span className="block text-lg font-extrabold text-neutral-900 tabular-nums">{p.leadCount}</span>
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
