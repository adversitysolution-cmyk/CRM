"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { saveTeamNumber } from "@/actions/whatsapp-settings"

export type TeamNumberRow = { userId: string; name: string; title: string | null; accountId: string | null; callNumber: string | null }
export type NumberOption = { id: string; label: string; takenBy: string | null }

function Row({ row, options }: { row: TeamNumberRow; options: NumberOption[] }) {
  const router = useRouter()
  const [accountId, setAccountId] = React.useState(row.accountId ?? "")
  const [callNumber, setCallNumber] = React.useState(row.callNumber ?? "")
  const [pending, startTransition] = React.useTransition()
  const dirty = accountId !== (row.accountId ?? "") || callNumber.trim() !== (row.callNumber ?? "")
  function save() {
    startTransition(async () => {
      const result = await saveTeamNumber({ userId: row.userId, accountId: accountId || null, callNumber: callNumber.trim() || null })
      if (!result.ok) return void toast.error(result.message ?? "Could not save")
      toast.success(`Saved for ${row.name}`)
      router.refresh()
    })
  }
  return (
    <li className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{row.name}</p><p className="truncate text-[11px] text-neutral-500">{row.title ?? "Telecaller"}</p></div>
      <select aria-label={`WhatsApp number for ${row.name}`} value={accountId} onChange={(event) => setAccountId(event.target.value)} className="h-9 rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs">
        <option value="">Shared number (none of their own)</option>
        {options.map((option) => <option key={option.id} value={option.id} disabled={!!option.takenBy && option.id !== row.accountId}>{option.label}{option.takenBy && option.id !== row.accountId ? ` (${option.takenBy})` : ""}</option>)}
      </select>
      <Input aria-label={`SIM number for ${row.name}`} value={callNumber} onChange={(event) => setCallNumber(event.target.value)} placeholder="SIM for calls, +91…" inputMode="tel" className="h-9 rounded-lg text-xs" />
      <Button onClick={save} disabled={pending || !dirty} className="h-9 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-700">Save</Button>
    </li>
  )
}

export function TeamNumbers({ rows, options }: { rows: TeamNumberRow[]; options: NumberOption[] }) {
  if (rows.length === 0) return <p className="mt-3 text-xs text-neutral-500">Add telecallers under My team first. Then give each of them a number here.</p>
  return <ul className="mt-2 divide-y divide-[#EEF2FB]">{rows.map((row) => <Row key={`${row.userId}:${row.accountId ?? ""}:${row.callNumber ?? ""}`} row={row} options={options} />)}</ul>
}
