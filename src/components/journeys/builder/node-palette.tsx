"use client"

import * as React from "react"
import { GripVertical } from "lucide-react"
import { NODE_TYPES, type NodeCategory } from "@/lib/journeys/graph"
import { CATEGORY_STYLE, NODE_ICONS } from "@/components/journeys/builder/node-visuals"
import { useLookups } from "@/components/journeys/builder/lookups"

export const DRAG_MIME = "application/x-leadhub-journey-node"
const TABS: { id: NodeCategory; label: string }[] = [
  { id: "trigger", label: "Triggers" },
  { id: "action", label: "Actions" },
  { id: "rule", label: "Rules" },
]

export function NodePalette({ onAdd }: { onAdd: (type: string) => void }) {
  const [tab, setTab] = React.useState<NodeCategory>("trigger")
  const lookups = useLookups()
  return <aside className="flex w-64 shrink-0 flex-col border-r border-[#DCE3F5] bg-white" aria-label="Journey steps">
    <div role="tablist" className="flex gap-1 border-b border-[#E6ECFB] p-2">
      {TABS.map((item) => <button key={item.id} role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
        className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${tab === item.id ? "bg-brand text-white" : "text-neutral-600 hover:bg-[#ECF1FF]"}`}>{item.label}</button>)}
    </div>
    <p className="px-3 pt-3 text-[11px] leading-snug text-neutral-500">Drag a step onto the canvas, or click it to add it after the selected step.</p>
    <div className="flex-1 space-y-2 overflow-y-auto p-3">
      {NODE_TYPES.filter((def) => def.category === tab).map((def) => {
        const Icon = NODE_ICONS[def.type]
        const style = CATEGORY_STYLE[def.category]
        // The WhatsApp step needs the plan and a connected number. Without them it is shown, with the reason, but cannot be added.
        const blockedReason = def.type === "action.whatsapp" && !lookups.whatsapp.available ? lookups.whatsapp.reason : null
        const body = <>
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${style.chip}`}><Icon className="size-4" /></span>
          <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">{def.label}{def.comingSoon && <span className="rounded-full bg-neutral-100 px-1.5 py-0.5 text-[9px] font-semibold text-neutral-500">Soon</span>}</span><span className="mt-0.5 block text-[10px] leading-snug text-neutral-500">{blockedReason ?? def.description}</span></span>
        </>
        return def.comingSoon || blockedReason
          ? <div key={def.type} className="flex items-start gap-2.5 rounded-xl border border-[#E6ECFB] bg-[#F5F8FF] p-2.5 opacity-60">{body}</div>
          : <button key={def.type} type="button" draggable onClick={() => onAdd(def.type)}
              onDragStart={(event) => { event.dataTransfer.setData(DRAG_MIME, def.type); event.dataTransfer.effectAllowed = "move" }}
              className="group flex w-full cursor-grab items-start gap-2.5 rounded-xl border border-[#DCE3F5] bg-white p-2.5 text-left transition-colors hover:border-brand active:cursor-grabbing">
              {body}<GripVertical className="mt-1 size-3.5 shrink-0 text-neutral-300 group-hover:text-neutral-500" />
            </button>
      })}
    </div>
  </aside>
}
