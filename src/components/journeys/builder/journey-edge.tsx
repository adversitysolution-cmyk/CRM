"use client"

import { BaseEdge, EdgeLabelRenderer, getBezierPath, useReactFlow, type EdgeProps } from "@xyflow/react"
import { X } from "lucide-react"

/** A connection between two steps, with its label and a button to remove it. */
export function JourneyEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style, label, selected }: EdgeProps) {
  const { deleteElements } = useReactFlow()
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition })
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={28} style={{ ...style, stroke: selected ? "#1212c8" : style?.stroke, strokeWidth: selected ? 2.5 : style?.strokeWidth }} />
      <EdgeLabelRenderer>
        <div style={{ position: "absolute", transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, pointerEvents: "all" }} className="nodrag nopan flex flex-col items-center gap-1">
          {label ? <span className="pointer-events-none rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700 ring-1 ring-[#DCE3F5]">{label}</span> : null}
          <button
            type="button"
            aria-label="Remove this connection"
            title="Remove this connection"
            onClick={(event) => { event.stopPropagation(); void deleteElements({ edges: [{ id }] }) }}
            className={`flex size-5 items-center justify-center rounded-full border bg-white text-neutral-500 shadow-sm transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-brand ${selected ? "border-brand text-brand" : "border-[#DCE3F5]"}`}
          >
            <X className="size-3" />
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
