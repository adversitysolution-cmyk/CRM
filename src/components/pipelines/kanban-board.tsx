"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowUpRight, User as UserIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import { moveLeadCard, setLeadValue } from "@/actions/pipelines"

export type KanbanLead = {
  id: string
  name: string | null
  email: string | null
  phone: string | null
  value: number | null
  assignedTo: { id: string; name: string } | null
}

export type KanbanColumn = {
  id: string
  name: string
  color: string
  isWonStage: boolean
  isLostStage: boolean
  totalValue: number
  leads: KanbanLead[]
}

function formatMoney(n: number) {
  return n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 })
}

export function KanbanBoard({
  columns: initialColumns,
}: {
  columns: KanbanColumn[]
  currentRole: string
}) {
  const [columns, setColumns] = React.useState(initialColumns)
  const [draggingLeadId, setDraggingLeadId] = React.useState<string | null>(null)
  const [dragOverColumnId, setDragOverColumnId] = React.useState<string | null>(null)
  const router = useRouter()

  React.useEffect(() => setColumns(initialColumns), [initialColumns])

  function findLead(leadId: string): { lead: KanbanLead; columnId: string } | null {
    for (const col of columns) {
      const lead = col.leads.find((l) => l.id === leadId)
      if (lead) return { lead, columnId: col.id }
    }
    return null
  }

  async function handleDrop(toColumnId: string) {
    setDragOverColumnId(null)
    const leadId = draggingLeadId
    setDraggingLeadId(null)
    if (!leadId) return

    const found = findLead(leadId)
    if (!found || found.columnId === toColumnId) return

    const previous = columns
    // Optimistic move.
    setColumns((cols) =>
      cols.map((col) => {
        if (col.id === found.columnId) {
          const lead = col.leads.find((l) => l.id === leadId)!
          return { ...col, leads: col.leads.filter((l) => l.id !== leadId), totalValue: col.totalValue - (lead.value ?? 0) }
        }
        if (col.id === toColumnId) {
          const lead = found.lead
          return { ...col, leads: [lead, ...col.leads], totalValue: col.totalValue + (lead.value ?? 0) }
        }
        return col
      })
    )

    const result = await moveLeadCard(leadId, toColumnId)
    if (!result.ok) {
      toast.error(result.message ?? "Couldn't move lead — reverting")
      setColumns(previous)
    } else {
      router.refresh()
    }
  }

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {columns.map((col) => (
        <div
          key={col.id}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOverColumnId(col.id)
          }}
          onDragLeave={() => setDragOverColumnId((id) => (id === col.id ? null : id))}
          onDrop={(e) => {
            e.preventDefault()
            handleDrop(col.id)
          }}
          className={`flex w-72 shrink-0 flex-col rounded-2xl border bg-[#FAF8F5] transition-colors ${
            dragOverColumnId === col.id ? "border-neutral-400 bg-[#F2EFE9]" : "border-[#E2DFD8]"
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#ECE9E2] px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: col.color }} />
              <span className="truncate text-sm font-bold text-neutral-900">{col.name}</span>
              <span className="shrink-0 rounded-md border border-[#E2DFD8] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600">
                {col.leads.length}
              </span>
            </div>
          </div>
          <div className="border-b border-[#ECE9E2] px-3.5 py-2 text-[11px] font-semibold text-neutral-500">
            {formatMoney(col.totalValue)}
          </div>

          <div className="flex-1 space-y-2 p-2.5">
            {col.leads.length === 0 && (
              <p className="px-1 py-6 text-center text-[11px] text-neutral-400">No leads</p>
            )}
            {col.leads.map((lead) => (
              <LeadCard
                key={lead.id}
                lead={lead}
                onDragStart={() => setDraggingLeadId(lead.id)}
                onDragEnd={() => setDraggingLeadId(null)}
                onValueSaved={(value) => {
                  setColumns((cols) =>
                    cols.map((c) =>
                      c.id !== col.id
                        ? c
                        : {
                            ...c,
                            totalValue: c.totalValue - (lead.value ?? 0) + (value ?? 0),
                            leads: c.leads.map((l) => (l.id === lead.id ? { ...l, value } : l)),
                          }
                    )
                  )
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function LeadCard({
  lead,
  onDragStart,
  onDragEnd,
  onValueSaved,
}: {
  lead: KanbanLead
  onDragStart: () => void
  onDragEnd: () => void
  onValueSaved: (value: number | null) => void
}) {
  const [editingValue, setEditingValue] = React.useState(false)
  const [valueInput, setValueInput] = React.useState(lead.value != null ? String(lead.value) : "")
  const [pending, startTransition] = React.useTransition()

  function saveValue() {
    const trimmed = valueInput.trim()
    const parsed = trimmed === "" ? null : Number(trimmed)
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
      setEditingValue(false)
      setValueInput(lead.value != null ? String(lead.value) : "")
      return
    }
    setEditingValue(false)
    startTransition(async () => {
      const result = await setLeadValue(lead.id, parsed)
      if (result.ok) {
        onValueSaved(parsed)
      } else {
        toast.error(result.message ?? "Couldn't save value")
      }
    })
  }

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className="cursor-grab space-y-2 rounded-xl border border-[#ECE9E2] bg-white p-3 shadow-2xs active:cursor-grabbing"
    >
      <div className="flex items-start justify-between gap-1.5">
        <Link
          href={`/dashboard/calls/${lead.id}`}
          className="group flex min-w-0 items-center gap-1 text-xs font-bold text-neutral-900 hover:underline underline-offset-2"
        >
          <span className="truncate">{lead.name ?? lead.email ?? "Unnamed lead"}</span>
          <ArrowUpRight className="size-3 shrink-0 text-neutral-300 group-hover:text-neutral-600" />
        </Link>
      </div>

      {editingValue ? (
        <Input
          autoFocus
          type="number"
          min={0}
          value={valueInput}
          onChange={(e) => setValueInput(e.target.value)}
          onBlur={saveValue}
          onKeyDown={(e) => {
            if (e.key === "Enter") saveValue()
            if (e.key === "Escape") {
              setEditingValue(false)
              setValueInput(lead.value != null ? String(lead.value) : "")
            }
          }}
          className="h-7 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
        />
      ) : (
        <button
          onClick={() => setEditingValue(true)}
          disabled={pending}
          className="text-[11px] font-semibold text-neutral-700 hover:text-neutral-900"
        >
          {lead.value != null ? formatMoney(lead.value) : "+ Add value"}
        </button>
      )}

      {lead.assignedTo && (
        <p className="flex items-center gap-1 text-[10px] text-neutral-500">
          <UserIcon className="size-2.5" />
          {lead.assignedTo.name}
        </p>
      )}
    </div>
  )
}
