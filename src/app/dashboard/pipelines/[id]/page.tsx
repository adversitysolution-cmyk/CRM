import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { ChevronLeft, LayoutGrid } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getPipelineDetail, listTeamsForOrg } from "@/lib/queries/pipelines"
import { PipelineNameControl } from "@/components/pipelines/pipeline-name-control"
import { SaveAsTemplateButton } from "@/components/pipelines/save-as-template-button"
import { PipelineStagesView } from "@/components/pipelines/pipeline-stages-view"
import { AddStageForm } from "@/components/pipelines/add-stage-form"
import { PipelineAssigneesCard } from "@/components/pipelines/pipeline-assignees-card"
import { prisma } from "@/lib/db"
import { entitlementsOf, minimumPlanNames } from "@/lib/plan-service"

const STAGE_FEATURE_KEYS = ["WHATSAPP", "EMAIL", "MEETING", "QUOTATION", "PAYMENT", "WEBHOOK"] as const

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
  const [pipeline, teams, assignees, people] = await Promise.all([
    getPipelineDetail(organization.id, id),
    listTeamsForOrg(organization.id),
    prisma.pipelineAssignee.findMany({ where: { pipelineId: id }, select: { userId: true } }),
    prisma.membership.findMany({ where: { organizationId: organization.id, role: { in: ["TELECALLER", "MEMBER"] }, user: { active: true } }, select: { userId: true, role: true, availableForLeads: true, user: { select: { name: true } } }, orderBy: { user: { name: "asc" } } }),
  ])
  if (!pipeline) notFound()
  const planEntitlements = entitlementsOf(organization)
  const minimumPlanByFeature = await minimumPlanNames(STAGE_FEATURE_KEYS)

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
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SaveAsTemplateButton pipelineId={pipeline.id} defaultName={`${pipeline.name} template`.slice(0, 60)} />
          <Link
            href={`/dashboard/pipelines/${pipeline.id}/board`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 transition-colors"
          >
            <LayoutGrid className="size-3.5" />
            View board
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs">
        <AddStageForm pipelineId={pipeline.id} />
      </div>

      <PipelineAssigneesCard
        pipelineId={pipeline.id}
        chosen={assignees.map((row) => row.userId)}
        people={people.map((person) => ({ userId: person.userId, name: person.user.name, role: person.role, available: person.availableForLeads }))}
      />

      <PipelineStagesView
        pipelineId={pipeline.id}
        initialStages={pipeline.stages}
        plan={{ name: planEntitlements.planName, features: planEntitlements.features, minimumPlanByFeature }}
        teams={teams}
      />
    </div>
  )
}
