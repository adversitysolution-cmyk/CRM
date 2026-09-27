import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { ChevronLeft, Settings } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getKanbanBoard } from "@/lib/queries/pipelines"
import { KanbanBoard } from "@/components/pipelines/kanban-board"
import { AutoRefresh } from "@/components/leads/auto-refresh"

export const metadata: Metadata = { title: "Board" }

export default async function PipelineBoardPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN" && membership.role !== "MEMBER") {
    redirect("/dashboard/leads")
  }

  const { id } = await params
  const board = await getKanbanBoard(organization.id, id)
  if (!board) notFound()

  return (
    <div className="space-y-6">
      <AutoRefresh intervalMs={10_000} />
      <div className="flex items-center justify-between gap-4">
        <Link
          href={`/dashboard/pipelines/${id}`}
          className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 transition-colors"
        >
          <ChevronLeft className="size-3.5" />
          Back to pipeline settings
        </Link>
        <Link
          href={`/dashboard/pipelines/${id}`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D5CD] bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#F2EFE9] transition-colors"
        >
          <Settings className="size-3.5" />
          Configure stages
        </Link>
      </div>

      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">{board.name}</h1>

      <KanbanBoard columns={board.columns} currentRole={membership.role} />
    </div>
  )
}
