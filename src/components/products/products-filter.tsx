"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export function ProductsFilter({ types }: { types: { id: string; name: string }[] }) {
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
  const trigger = "h-10 w-full rounded-xl border-[#C7D1EE] bg-white text-xs sm:w-44"

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <form onSubmit={(e) => { e.preventDefault(); update({ q: q.trim() || undefined }) }} className="relative w-full sm:w-64">
        <Search className="pointer-events-none absolute left-3 top-3 size-4 text-neutral-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" aria-label="Search products" className="h-10 rounded-xl border-[#C7D1EE] bg-white pl-9 text-xs" />
      </form>
      <Select value={params.get("type") ?? "all"} onValueChange={(value) => update({ type: value === "all" ? undefined : value })}>
        <SelectTrigger aria-label="Filter by type" className={trigger}><SelectValue placeholder="All types" /></SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
          <SelectItem value="all" className="text-xs">All types</SelectItem>
          <SelectItem value="none" className="text-xs">No type</SelectItem>
          {types.map((type) => <SelectItem key={type.id} value={type.id} className="text-xs">{type.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={params.get("status") ?? "all"} onValueChange={(value) => update({ status: value === "all" ? undefined : value })}>
        <SelectTrigger aria-label="Filter by status" className={trigger}><SelectValue placeholder="All" /></SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
          <SelectItem value="all" className="text-xs">Active and paused</SelectItem>
          <SelectItem value="ACTIVE" className="text-xs">Active</SelectItem>
          <SelectItem value="PAUSED" className="text-xs">Paused</SelectItem>
        </SelectContent>
      </Select>
      {params.toString() && (
        <Button type="button" variant="ghost" onClick={() => { setQ(""); router.push(pathname) }} className="h-10 rounded-xl px-3 text-xs text-neutral-600"><X className="mr-1 size-3.5" /> Reset</Button>
      )}
    </div>
  )
}
