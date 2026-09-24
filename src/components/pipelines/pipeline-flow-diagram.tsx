import { ArrowRight, MessageCircle, Mail, Video, FileText, CreditCard, Webhook, Trophy, XCircle } from "lucide-react"
import type { StageRow } from "@/components/pipelines/stage-list"

const FEATURE_ICONS: { key: keyof StageRow & string; icon: typeof MessageCircle; label: string }[] = [
  { key: "allowWhatsApp", icon: MessageCircle, label: "WhatsApp" },
  { key: "allowEmail", icon: Mail, label: "Email" },
  { key: "allowMeeting", icon: Video, label: "Meeting" },
  { key: "allowQuotation", icon: FileText, label: "Quotation" },
  { key: "allowPayment", icon: CreditCard, label: "Payment" },
  { key: "allowWebhook", icon: Webhook, label: "Webhook" },
]

/**
 * Read-only visual overview of a pipeline — the same stages StageList lets
 * you edit, laid out left-to-right as a flow so an admin can see the whole
 * shape of the process (who owns what, what's enabled where) at a glance,
 * without scrolling through settings accordions. Configuration still only
 * happens in the list view; this is purely for making a decision at a look.
 */
export function PipelineFlowDiagram({ stages }: { stages: StageRow[] }) {
  if (stages.length === 0) {
    return <p className="text-xs text-neutral-500">No stages yet — add one to see the flow.</p>
  }

  return (
    <div className="flex items-stretch gap-2 overflow-x-auto pb-3">
      {stages.map((stage, i) => (
        <div key={stage.id} className="flex items-stretch gap-2 shrink-0">
          <div className="flex w-56 shrink-0 flex-col rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: stage.color }} />
              <p className="truncate text-sm font-bold text-neutral-900">{stage.name}</p>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {stage.isEntryStage && (
                <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-1.5 py-0.5 text-[9px] font-semibold text-neutral-600">
                  Entry
                </span>
              )}
              {stage.isWonStage && (
                <span className="inline-flex items-center gap-0.5 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                  <Trophy className="size-2.5" /> Won
                </span>
              )}
              {stage.isLostStage && (
                <span className="inline-flex items-center gap-0.5 rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[9px] font-semibold text-red-700">
                  <XCircle className="size-2.5" /> Lost
                </span>
              )}
              <span className="text-[9px] text-neutral-400">{stage.leadCount} lead{stage.leadCount === 1 ? "" : "s"}</span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1">
              {FEATURE_ICONS.filter((f) => stage[f.key]).map((f) => (
                <span
                  key={f.key}
                  title={f.label}
                  className="flex size-6 items-center justify-center rounded-md border border-[#ECE9E2] bg-[#FAF8F5] text-neutral-500"
                >
                  <f.icon className="size-3" />
                </span>
              ))}
              {FEATURE_ICONS.every((f) => !stage[f.key]) && (
                <span className="text-[10px] text-neutral-400">No actions enabled</span>
              )}
            </div>

            <div className="mt-3 border-t border-[#ECE9E2] pt-2">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-neutral-400">Default owner</p>
              <p className="text-[11px] font-medium text-neutral-700">
                {stage.defaultAssignee ? stage.defaultAssignee.name : <span className="text-neutral-400">Manual only</span>}
              </p>
            </div>

            {stage.roles.length > 0 && (
              <div className="mt-2">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-neutral-400">Who can move in</p>
                <p className="text-[11px] font-medium text-neutral-700">{stage.roles.join(", ")}</p>
              </div>
            )}
          </div>

          {i < stages.length - 1 && (
            <div className="flex shrink-0 items-center text-neutral-300">
              <ArrowRight className="size-5" />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
