"use client"

import * as React from "react"
import { List, Workflow } from "lucide-react"
import { StageList, type StageRow, type AssignableMember } from "@/components/pipelines/stage-list"
import { PipelineFlowDiagram } from "@/components/pipelines/pipeline-flow-diagram"
import type { Plan } from "@prisma/client"

/** Two views of the same stages — Edit (the settings accordion) to configure, Diagram (read-only) to see the whole flow at a glance and decide. Neither replaces the other. */
export function PipelineStagesView({
  pipelineId,
  initialStages,
  plan,
  assignableMembers,
}: {
  pipelineId: string
  initialStages: StageRow[]
  plan: Plan
  assignableMembers: AssignableMember[]
}) {
  const [view, setView] = React.useState<"edit" | "diagram">("edit")

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2DFD8] bg-white p-1 shadow-2xs">
        <button
          type="button"
          onClick={() => setView("edit")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            view === "edit" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-[#F4F1EA]"
          }`}
        >
          <List className="size-3.5" />
          Edit
        </button>
        <button
          type="button"
          onClick={() => setView("diagram")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            view === "diagram" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-[#F4F1EA]"
          }`}
        >
          <Workflow className="size-3.5" />
          Diagram
        </button>
      </div>

      {view === "edit" ? (
        <StageList pipelineId={pipelineId} initialStages={initialStages} plan={plan} assignableMembers={assignableMembers} />
      ) : (
        <PipelineFlowDiagram stages={initialStages} />
      )}
    </div>
  )
}
