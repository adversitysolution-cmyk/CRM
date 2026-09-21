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
}: {
  sources: { id: string; name: string }[]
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
        <Search className="text-muted-foreground absolute top-2.5 left-2.5 size-4" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email, phone…"
          className="pl-8"
        />
      </form>

      <Select
        value={searchParams.get("source") ?? "all"}
        onValueChange={(value) => updateParams({ source: value === "all" ? undefined : value })}
      >
        <SelectTrigger className="w-full sm:w-48">
          <SelectValue placeholder="All sources" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All sources</SelectItem>
          {sources.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <DateRangePicker
        from={searchParams.get("from") ?? undefined}
        to={searchParams.get("to") ?? undefined}
        onChange={(from, to) => updateParams({ from, to })}
      />

      <div className="flex gap-2">
        <Button type="button" onClick={handleApply}>
          Apply
        </Button>
        <Button type="button" variant="ghost" onClick={handleReset}>
          <X className="size-4" />
          Reset
        </Button>
      </div>

      <div className="sm:ml-auto">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              <Download className="size-4" />
              Download
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <a href={`${exportHref}&format=xlsx`}>Excel (.xlsx)</a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={`${exportHref}&format=csv`}>CSV</a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
