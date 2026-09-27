"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ArrowUpRight,
  CircleDollarSign,
  CircleX,
  Search,
  Trophy,
  User as UserIcon,
  Users,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { moveLeadCard, setLeadValue } from "@/actions/pipelines"
import { formatINR } from "@/lib/currency"

const LOST_REASONS = [
  { value: "BUDGET", label: "Budget" },
  { value: "TIMING", label: "Bad timing" },
  { value: "COMPETITOR", label: "Went with a competitor" },
  { value: "UNRESPONSIVE", label: "Unresponsive" },
  { value: "NOT_QUALIFIED", label: "Not qualified" },
  { value: "OTHER", label: "Other" },
] as const

export type KanbanLead = {
  id: string
  name: string | null
  email: string | null
  phone: string | null
  value: number | null
  sourceName: string
  receivedAt: string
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
  return formatINR(n, { maximumFractionDigits: 0 })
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
  const [query, setQuery] = React.useState("")
  const [source, setSource] = React.useState("all")
  const [outcome, setOutcome] = React.useState<"all" | "open" | "won" | "lost">("all")
  const [period, setPeriod] = React.useState<"all" | "7" | "30" | "90">("all")
  const [estimate, setEstimate] = React.useState<"all" | "estimated" | "unestimated">("all")
  const [pendingLostDrop, setPendingLostDrop] = React.useState<{ leadId: string; toColumnId: string; columnId: string } | null>(null)
  const [lostReason, setLostReason] = React.useState<string>("")
  const [lostReasonNote, setLostReasonNote] = React.useState("")
  const [confirmingLostDrop, setConfirmingLostDrop] = React.useState(false)
  const router = useRouter()

  React.useEffect(() => setColumns(initialColumns), [initialColumns])

  const sources = React.useMemo(
    () => Array.from(new Set(columns.flatMap((column) => column.leads.map((lead) => lead.sourceName)))).sort(),
    [columns],
  )

  const filteredColumns = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    const cutoff = period === "all"
      ? null
      : Date.now() - Number(period) * 24 * 60 * 60 * 1000

    return columns.map((column) => {
      const outcomeMatches =
        outcome === "all" ||
        (outcome === "won" && column.isWonStage) ||
        (outcome === "lost" && column.isLostStage) ||
        (outcome === "open" && !column.isWonStage && !column.isLostStage)

      const leads = outcomeMatches
        ? column.leads.filter((lead) => {
            const searchText = [lead.name, lead.email, lead.phone, lead.sourceName, lead.assignedTo?.name]
              .filter(Boolean)
              .join(" ")
              .toLowerCase()
            const estimateMatches =
              estimate === "all" ||
              (estimate === "estimated" && lead.value !== null) ||
              (estimate === "unestimated" && lead.value === null)
            return (
              (!normalizedQuery || searchText.includes(normalizedQuery)) &&
              (source === "all" || lead.sourceName === source) &&
              estimateMatches &&
              (cutoff === null || new Date(lead.receivedAt).getTime() >= cutoff)
            )
          })
        : []

      return {
        ...column,
        leads,
        totalValue: leads.reduce((sum, lead) => sum + (lead.value ?? 0), 0),
      }
    })
  }, [columns, estimate, outcome, period, query, source])

  const summary = React.useMemo(() => {
    const total = filteredColumns.flatMap((column) => column.leads.map((lead) => ({ lead, column })))
    const open = total.filter(({ column }) => !column.isWonStage && !column.isLostStage)
    const won = total.filter(({ column }) => column.isWonStage)
    const lost = total.filter(({ column }) => column.isLostStage)
    const sum = (items: typeof total) => items.reduce((value, { lead }) => value + (lead.value ?? 0), 0)
    return {
      totalCount: total.length,
      totalValue: sum(total),
      openCount: open.length,
      openValue: sum(open),
      wonCount: won.length,
      wonValue: sum(won),
      lostCount: lost.length,
      lostValue: sum(lost),
      unestimatedCount: total.filter(({ lead }) => lead.value === null).length,
    }
  }, [filteredColumns])

  const hasFilters = query !== "" || source !== "all" || outcome !== "all" || period !== "all" || estimate !== "all"

  function resetFilters() {
    setQuery("")
    setSource("all")
    setOutcome("all")
    setPeriod("all")
    setEstimate("all")
  }

  function findLead(leadId: string): { lead: KanbanLead; columnId: string } | null {
    for (const col of columns) {
      const lead = col.leads.find((l) => l.id === leadId)
      if (lead) return { lead, columnId: col.id }
    }
    return null
  }

  function applyOptimisticMove(leadId: string, found: { lead: KanbanLead; columnId: string }, toColumnId: string) {
    const previous = columns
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
    return previous
  }

  async function handleDrop(toColumnId: string, toColumnIsLostStage: boolean) {
    setDragOverColumnId(null)
    const leadId = draggingLeadId
    setDraggingLeadId(null)
    if (!leadId) return

    const found = findLead(leadId)
    if (!found || found.columnId === toColumnId) return

    // A lost stage needs a reason before the move happens — prompt instead
    // of moving optimistically and finding out from the server's rejection.
    if (toColumnIsLostStage) {
      setPendingLostDrop({ leadId, toColumnId, columnId: found.columnId })
      return
    }

    const previous = applyOptimisticMove(leadId, found, toColumnId)
    const result = await moveLeadCard(leadId, toColumnId)
    if (!result.ok) {
      toast.error(result.message ?? "Couldn't move lead — reverting")
      setColumns(previous)
    } else {
      router.refresh()
    }
  }

  function closeLostDropDialog() {
    setPendingLostDrop(null)
    setLostReason("")
    setLostReasonNote("")
  }

  async function confirmLostDrop() {
    if (!pendingLostDrop || !lostReason) return
    const { leadId, toColumnId, columnId } = pendingLostDrop
    const found = { lead: columns.find((c) => c.id === columnId)!.leads.find((l) => l.id === leadId)!, columnId }

    setConfirmingLostDrop(true)
    const previous = applyOptimisticMove(leadId, found, toColumnId)
    const result = await moveLeadCard(
      leadId,
      toColumnId,
      lostReason as "BUDGET" | "TIMING" | "COMPETITOR" | "UNRESPONSIVE" | "NOT_QUALIFIED" | "OTHER",
      lostReasonNote.trim() || undefined
    )
    setConfirmingLostDrop(false)
    if (!result.ok) {
      toast.error(result.message ?? "Couldn't move lead — reverting")
      setColumns(previous)
    } else {
      router.refresh()
    }
    closeLostDropDialog()
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <BoardStat label="Pipeline leads" count={summary.totalCount} value={summary.totalValue} icon={Users} />
        <BoardStat label="Open pipeline" count={summary.openCount} value={summary.openValue} icon={CircleDollarSign} />
        <BoardStat label="Won" count={summary.wonCount} value={summary.wonValue} icon={Trophy} />
        <BoardStat label="Lost" count={summary.lostCount} value={summary.lostValue} icon={CircleX} />
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-neutral-500">Not estimated</p>
          <p className="mt-2 text-xl font-extrabold text-neutral-900">{summary.unestimatedCount}</p>
          <p className="mt-1 text-[10px] text-neutral-400">leads awaiting an estimate</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2DFD8] bg-white p-3 shadow-2xs">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-neutral-400" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search lead, contact, assignee..."
            className="h-9 rounded-xl border-[#D8D5CD] bg-white pl-9 text-xs text-neutral-900"
          />
        </div>
        <BoardFilter value={source} onChange={setSource} label="Source">
          <option value="all">All sources</option>
          {sources.map((item) => <option key={item} value={item}>{item}</option>)}
        </BoardFilter>
        <BoardFilter value={outcome} onChange={(value) => setOutcome(value as typeof outcome)} label="Outcome">
          <option value="all">All outcomes</option>
          <option value="open">Open</option>
          <option value="won">Won</option>
          <option value="lost">Lost</option>
        </BoardFilter>
        <BoardFilter value={period} onChange={(value) => setPeriod(value as typeof period)} label="Received">
          <option value="all">All time</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
        </BoardFilter>
        <BoardFilter value={estimate} onChange={(value) => setEstimate(value as typeof estimate)} label="Estimate">
          <option value="all">All estimates</option>
          <option value="estimated">Estimated</option>
          <option value="unestimated">Not estimated</option>
        </BoardFilter>
        {hasFilters && (
          <button onClick={resetFilters} className="h-9 px-2 text-xs font-semibold text-neutral-500 hover:text-neutral-900">
            Reset
          </button>
        )}
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
      {filteredColumns.map((col) => (
        <div
          key={col.id}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOverColumnId(col.id)
          }}
          onDragLeave={() => setDragOverColumnId((id) => (id === col.id ? null : id))}
          onDrop={(e) => {
            e.preventDefault()
            handleDrop(col.id, col.isLostStage)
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
            {formatMoney(col.totalValue)} estimated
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

      <Dialog open={pendingLostDrop !== null} onOpenChange={(open) => !open && closeLostDropDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Why was this lead lost?</DialogTitle>
            <DialogDescription>
              This lead automatically re-enters the pipeline for a second attempt after the org&apos;s recycle period.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Select value={lostReason} onValueChange={setLostReason}>
              <SelectTrigger className="h-10 rounded-xl border-[#D8D5CD] bg-white text-xs w-full">
                <SelectValue placeholder="Choose a reason" />
              </SelectTrigger>
              <SelectContent>
                {LOST_REASONS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea
              value={lostReasonNote}
              onChange={(e) => setLostReasonNote(e.target.value)}
              placeholder="Anything else worth noting? (optional)"
              className="min-h-16 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeLostDropDialog} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={confirmLostDrop}
              disabled={!lostReason || confirmingLostDrop}
              className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800"
            >
              Move to lost
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function BoardStat({
  label,
  count,
  value,
  icon: Icon,
}: {
  label: string
  count: number
  value: number
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-neutral-500">{label}</p>
        <Icon className="size-4 text-neutral-400" />
      </div>
      <p className="mt-2 text-xl font-extrabold text-neutral-900">{formatMoney(value)}</p>
      <p className="mt-1 text-[10px] text-neutral-400">{count} {count === 1 ? "lead" : "leads"}</p>
    </div>
  )
}

function BoardFilter({
  value,
  onChange,
  label,
  children,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  children: React.ReactNode
}) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 rounded-xl border border-[#D8D5CD] bg-white px-3 text-xs font-medium text-neutral-700 outline-none focus:border-neutral-500"
      >
        {children}
      </select>
    </label>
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
          {lead.value != null ? formatMoney(lead.value) : "Not estimated"}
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
