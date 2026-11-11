"use client"

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react"
import { AlertTriangle } from "lucide-react"
import { nodeTypeDef, type OutputHandle } from "@/lib/journeys/graph"
import { CATEGORY_STYLE, NODE_ICONS, summarize } from "@/components/journeys/builder/node-visuals"
import type { NodeStats } from "@/lib/journeys/stats-types"
import { useLookups } from "@/components/journeys/builder/lookups"

export type JourneyNodeData = { nodeType: string; config: Record<string, unknown>; issues: string[]; stats?: NodeStats }
export type JourneyFlowNode = Node<JourneyNodeData, "journey">

const HANDLE_LABEL: Record<OutputHandle, string> = { default: "", clicked: "Clicked", timeout: "No click", yes: "Yes", no: "No" }
function statChips(type: string, stats: NodeStats): { label: string; tone?: "bad" | "live" }[] {
  const chips: { label: string; tone?: "bad" | "live" }[] = []
  if (type === "trigger.leads") chips.push({ label: `${stats.done} entered` })
  else if (type === "action.email") { chips.push({ label: `${stats.sent ?? 0} sent` }); if (stats.sent) chips.push({ label: `${stats.clicked ?? 0} clicked` }) }
  else if (type === "action.whatsapp") { chips.push({ label: `${stats.sent ?? 0} sent` }); if (stats.sent) chips.push({ label: `${stats.opened ?? 0} read` }) }
  else if (type === "action.follow_up" || type === "action.call_task" || type === "action.mark_interest" || type === "action.end") chips.push({ label: `${stats.done} reached` })
  else if (type === "rule.wait") chips.push({ label: `${stats.done} passed` })
  if (stats.here > 0) chips.push({ label: `${stats.here} here now`, tone: "live" })
  if (stats.failed > 0) chips.push({ label: `${stats.failed} failed`, tone: "bad" })
  return chips
}
const handleClass = "!size-3 !border-2 !border-white !bg-neutral-700"

export function JourneyNodeCard({ data, selected }: NodeProps<JourneyFlowNode>) {
  const lookups = useLookups()
  const def = nodeTypeDef(data.nodeType)
  if (!def) return null
  const Icon = NODE_ICONS[data.nodeType]
  const style = CATEGORY_STYLE[def.category]
  const multi = def.outputs.length > 1
  return <div className={`w-[260px] rounded-2xl border bg-white p-3 shadow-sm transition-shadow ${selected ? "border-brand shadow-md ring-2 ring-brand/10" : style.ring}`}>
    {def.category !== "trigger" && <Handle type="target" position={Position.Left} className={handleClass} />}
    <div className="flex items-start gap-3">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${style.chip}`}><Icon className="size-4" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5"><span className="truncate text-sm font-bold text-foreground">{def.label}</span>{data.issues.length > 0 && <AlertTriangle className="size-3.5 shrink-0 text-amber-600" aria-label="Needs attention" />}</div>
        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-neutral-500">{summarize(data.nodeType, data.config, lookups)}</p>
      </div>
    </div>
    {data.stats && statChips(data.nodeType, data.stats).length > 0 && <div className="mt-2 flex flex-wrap gap-1 border-t border-[#E9EEFC] pt-2">{statChips(data.nodeType, data.stats).map((chip) => <span key={chip.label} className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${chip.tone === "bad" ? "bg-red-50 text-red-700" : chip.tone === "live" ? "bg-sky-50 text-sky-800" : "bg-[#ECF1FF] text-neutral-700"}`}>{chip.label}</span>)}</div>}
    {def.outputs.map((output, index) => <Handle key={output} id={output} type="source" position={Position.Right} className={handleClass}
      style={multi ? { top: index === 0 ? "30%" : "70%" } : undefined}>
      {multi && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600">{HANDLE_LABEL[output]}{data.stats && (output === "clicked" ? ` · ${data.stats.branchClicked ?? 0}` : output === "timeout" ? ` · ${data.stats.branchTimeout ?? 0}` : output === "yes" ? ` · ${data.stats.branchYes ?? 0}` : output === "no" ? ` · ${data.stats.branchNo ?? 0}` : "")}</span>}
    </Handle>)}
  </div>
}
