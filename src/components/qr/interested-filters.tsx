"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Download, Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

export function InterestedFilters({ channels }: { channels: { id: string; name: string }[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [q, setQ] = React.useState(params.get("q") ?? "")
  function update(updates: Record<string, string | undefined>) {
    const next = new URLSearchParams(params.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`${pathname}?${next.toString()}`)
  }
  const trigger = "h-10 w-full rounded-xl border-[#C7D1EE] bg-white text-xs sm:w-48"
  const exportQuery = params.toString()
  const link = (kind: string, format: string) => `/dashboard/interested/export?${exportQuery ? `${exportQuery}&` : ""}kind=${kind}&format=${format}`

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <form onSubmit={(e) => { e.preventDefault(); update({ q: q.trim() || undefined }) }} className="relative w-full sm:w-64">
        <Search className="pointer-events-none absolute left-3 top-3 size-4 text-neutral-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, what they want…" aria-label="Search" className="h-10 rounded-xl border-[#C7D1EE] bg-white pl-9 text-xs" />
      </form>
      <Select value={params.get("outcome") ?? "all"} onValueChange={(value) => update({ outcome: value === "all" ? undefined : value })}>
        <SelectTrigger aria-label="Filter by what happened" className={trigger}><SelectValue /></SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
          <SelectItem value="all" className="text-xs">Everyone</SelectItem>
          <SelectItem value="waiting" className="text-xs">Waiting: out of stock</SelectItem>
          <SelectItem value="notstocked" className="text-xs">We do not stock it</SelectItem>
          <SelectItem value="had" className="text-xs">We had it</SelectItem>
        </SelectContent>
      </Select>
      <Select value={params.get("status") ?? "open"} onValueChange={(value) => update({ status: value === "open" ? undefined : value })}>
        <SelectTrigger aria-label="Filter by status" className={trigger}><SelectValue /></SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
          <SelectItem value="open" className="text-xs">Still open</SelectItem>
          <SelectItem value="closed" className="text-xs">Done</SelectItem>
          <SelectItem value="all" className="text-xs">Open and done</SelectItem>
        </SelectContent>
      </Select>
      {channels.length > 0 && (
        <Select value={params.get("channel") ?? "all"} onValueChange={(value) => update({ channel: value === "all" ? undefined : value })}>
          <SelectTrigger aria-label="Filter by where they came from" className={trigger}><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
            <SelectItem value="all" className="text-xs">Every QR code and source</SelectItem>
            <SelectItem value="import" className="text-xs">Imported</SelectItem>
            {channels.map((channel) => <SelectItem key={channel.id} value={channel.id} className="text-xs">{channel.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {params.toString() && <Button type="button" variant="ghost" onClick={() => { setQ(""); router.push(pathname) }} className="h-10 rounded-xl px-3 text-xs text-neutral-600"><X className="mr-1 size-3.5" /> Reset</Button>}
      <div className="sm:ml-auto">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold shadow-2xs hover:bg-[#F5F8FF]"><Download className="mr-1.5 size-3.5" /> Export</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72 rounded-xl border-[#DCE3F5] bg-white p-1.5 shadow-md">
            <DropdownMenuLabel className="text-[11px] text-neutral-500">For the buying team: what to buy, no personal details</DropdownMenuLabel>
            <DropdownMenuItem asChild className="rounded-lg text-xs"><a href={link("summary", "xlsx")}>What to buy (Excel)</a></DropdownMenuItem>
            <DropdownMenuItem asChild className="rounded-lg text-xs"><a href={link("summary", "csv")}>What to buy (CSV)</a></DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[11px] text-neutral-500">Everyone, with names and contact details</DropdownMenuLabel>
            <DropdownMenuItem asChild className="rounded-lg text-xs"><a href={link("people", "xlsx")}>Full list (Excel)</a></DropdownMenuItem>
            <DropdownMenuItem asChild className="rounded-lg text-xs"><a href={link("people", "csv")}>Full list (CSV)</a></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
