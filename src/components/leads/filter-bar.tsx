"use client"

import * as React from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { Download, Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DateRangePicker } from "@/components/date-range-picker"

export function LeadsFilterBar({
  sources,
  pipelines,
}: {
  sources: { id: string; name: string }[]
  pipelines: { id: string; name: string }[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [q, setQ] = React.useState(searchParams.get("q") ?? "")

  function updateParams(updates: Record<string, string | undefined>) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value)
      else params.delete(key)
    }
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }

  function handleApply(e: React.FormEvent) {
    e.preventDefault()
    updateParams({ q: q || undefined })
  }

  function handleReset() {
    setQ("")
    router.push(pathname)
  }

  const exportHref = `/dashboard/leads/export?${searchParams.toString()}`

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <form onSubmit={handleApply} className="relative flex-1 sm:max-w-xs">
        <Search className="text-neutral-400 absolute top-3 left-3 size-4" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email, phone…"
          className="h-10 rounded-xl border-[#D8D5CD] bg-white pl-9 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
      </form>

      <Select
        value={searchParams.get("pipeline") ?? "all"}
        onValueChange={(value) => updateParams({ pipeline: value === "all" ? undefined : value })}
      >
        <SelectTrigger className="h-10 w-full sm:w-48 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-800 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900">
          <SelectValue placeholder="All pipelines" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
          <SelectItem value="all" className="text-xs">All pipelines</SelectItem>
          {pipelines.map((p) => (
            <SelectItem key={p.id} value={p.id} className="text-xs">
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={searchParams.get("source") ?? "all"}
        onValueChange={(value) => updateParams({ source: value === "all" ? undefined : value })}
      >
        <SelectTrigger className="h-10 w-full sm:w-48 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-800 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900">
          <SelectValue placeholder="All sources" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
          <SelectItem value="all" className="text-xs">All sources</SelectItem>
          {sources.map((s) => (
            <SelectItem key={s.id} value={s.id} className="text-xs">
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={searchParams.get("health") ?? "all"}
        onValueChange={(value) => updateParams({ health: value === "all" ? undefined : value })}
      >
        <SelectTrigger className="h-10 w-full sm:w-40 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-800 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900">
          <SelectValue placeholder="All health" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
          <SelectItem value="all" className="text-xs">All health</SelectItem>
          <SelectItem value="HOT" className="text-xs">Hot</SelectItem>
          <SelectItem value="WARM" className="text-xs">Warm</SelectItem>
          <SelectItem value="COLD" className="text-xs">Cold</SelectItem>
          <SelectItem value="STALE" className="text-xs">Stale</SelectItem>
        </SelectContent>
      </Select>

      <DateRangePicker
        from={searchParams.get("from") ?? undefined}
        to={searchParams.get("to") ?? undefined}
        onChange={(from, to) => updateParams({ from, to })}
      />

      <div className="flex gap-2">
        <Button
          type="button"
          onClick={handleApply}
          className="h-10 rounded-xl bg-neutral-900 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-neutral-800 transition-all cursor-pointer"
        >
          Apply
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={handleReset}
          className="h-10 rounded-xl px-3 text-xs text-neutral-600 hover:bg-[#F2EFE9] hover:text-neutral-900 transition-all cursor-pointer"
        >
          <X className="size-3.5 mr-1" />
          Reset
        </Button>
      </div>

      <div className="sm:ml-auto">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="h-10 rounded-xl border-[#D8D5CD] bg-white px-4 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#FAF8F5] transition-all cursor-pointer"
            >
              <Download className="size-3.5 mr-1.5 text-neutral-600" />
              Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-xl border-[#E2DFD8] bg-white p-1.5 shadow-md">
            <DropdownMenuItem asChild className="rounded-lg text-xs text-neutral-800 focus:bg-neutral-100">
              <a href={`${exportHref}&format=xlsx`} className="flex items-center gap-2">
                Excel (.xlsx)
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="rounded-lg text-xs text-neutral-800 focus:bg-neutral-100">
              <a href={`${exportHref}&format=csv`} className="flex items-center gap-2">
                CSV (.csv)
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
