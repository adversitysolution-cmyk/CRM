import { prisma } from "@/lib/db"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { ChevronLeft, LayoutGrid } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getPipelineDetail } from "@/lib/queries/pipelines"
import { PipelineNameControl } from "@/components/pipelines/pipeline-name-control"
import { StageList } from "@/components/pipelines/stage-list"
import { AddStageForm } from "@/components/pipelines/add-stage-form"

export const metadata: Metadata = { title: "Pipeline" }

export default async function PipelineDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")

  const { id } = await params
  const pipeline = await getPipelineDetail(organization.id, id)
  if (!pipeline) notFound()
  const memberships = await prisma.membership.findMany({ where: { organizationId: organization.id, user: { active: true } }, include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } })
  const members = memberships.map(m => ({ id: m.user.id, name: m.user.name, role: m.role }))

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/pipelines"
        className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 transition-colors"
      >
        <ChevronLeft className="size-3.5" />
        Back to pipelines
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <PipelineNameControl pipelineId={pipeline.id} name={pipeline.name} />
          {pipeline.isDefault && (
            <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
              Default
            </span>
          )}
        </div>
        <Link
          href={`/dashboard/pipelines/${pipeline.id}/board`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-neutral-800 transition-colors"
        >
          <LayoutGrid className="size-3.5" />
          View board
        </Link>
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
        <AddStageForm pipelineId={pipeline.id} />
      </div>

      <StageList pipelineId={pipeline.id} initialStages={pipeline.stages} members={members} plan={organization.plan} />
    </div>
  )
}
